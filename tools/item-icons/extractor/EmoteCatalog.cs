using System.Collections;
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using WolvenKit.Common.Services;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.CR2W;
using WolvenKit.RED4.Types;
using RedArchive = WolvenKit.RED4.Archive.Archive;
namespace ItemIconExtractor;

/// <summary>
/// Builds resources/cyberrp/shared/workspot-emotes.json from the game files: every .workspot bound to a
/// V skeleton, minus what is not an emote, classified from its name, with the duration of its longest clip.
/// See ../README.md, « Catalogue d'animations ».
/// </summary>
internal static class EmoteCatalog
{
    static readonly string[] PlayerRigs = [
        @"base\characters\entities\player\player_man_skeleton.rig",
        @"base\characters\entities\player\player_woman_skeleton.rig"];
    const string DancePath = @"base\workspots\player\ground\player__stand__dance__01.workspot";

    // Path fragments of workspots that are not emotes (lower case). Checked in this order; the first match is the reason.
    static readonly (string Fragment, string Reason)[] Excluded = [
        ("synced", "animation synchronisée à plusieurs"),
        ("takedown", "élimination"), ("finisher", "coup de grâce"), ("grapple", "élimination"),
        ("disposal", "élimination"), ("boss", "combat de boss"),
        (@"\devices\", "interaction avec un appareil"), ("device", "interaction avec un appareil"),
        ("turret", "interaction avec un appareil"), ("singledoor", "porte"), ("doubledoor", "porte"), (@"\doors\", "porte"),
        ("sex", "scène adulte"),
        ("vehicle", "véhicule"), (@"\av_", "véhicule"), ("veh_", "véhicule"), ("zodiac", "véhicule"),
        ("swim", "nage"), ("fpp", "vue à la 1re personne"), ("minigame", "interaction avec un appareil"),
    ];

    // Category from the file name tokens; the first matching group wins.
    static readonly (string Category, string[] Words)[] Categories = [
        ("dance", ["dance", "dancing"]),
        ("activities", ["smoke", "smoking", "cigarette", "joint", "phone", "drink", "drinking", "bottle", "beer",
            "eat", "eating", "guitar", "instrument", "piano", "walk", "jog", "run", "crouch", "treadmill", "pushups",
            "pullups", "exercise", "workout", "read", "book", "laptop", "type", "typing", "crawling", "concert", "cheer",
            "cheers", "radio", "mirror", "wash"]),
        ("lie", ["lie", "lying", "laying", "lay", "sleep", "sleeps", "unconcious", "unconscious"]),
        ("kneel", ["kneel", "kneeling", "knees", "onknees"]),
        ("sit", ["sit", "sitting", "seat"]),
        ("lean", ["lean"]),
        ("stand", ["stand", "standing"]),
    ];

    record Entry(string Id, string Category, string Workspot, double Seconds, bool Loops = false);

    /// Depot path of the looping copy of an emote, packed in cyberrp_emote_loops.archive.
    public static string LoopPath(string id) => @"cyberrp\workspots\loop\" + id + ".workspot";

    static byte[] Write(CR2WFile file)
    {
        using var stream = new MemoryStream();
        using (var writer = new CR2WWriter(stream, System.Text.Encoding.UTF8, true)) writer.WriteFile(file);
        return stream.ToArray();
    }

    // The mods loop a pose with a workSequence whose LoopInfinitely is set (entry clip, looping sequence, exit clip).
    // Game emotes have the same shape with LoopInfinitely off, so the copy turns it on for every sequence that holds an idle.
    static int MakeLooping(workWorkspotResource ws)
    {
        var count = 0;
        void Walk(workIEntry entry, bool root)
        {
            if (entry is workSequence seq && !root && seq.IdleAnim != (CName)"None" && !string.IsNullOrEmpty(seq.IdleAnim.GetResolvedText())) { seq.LoopInfinitely = true; count++; }
            if (entry is workIContainerEntry container)
                foreach (var child in container.List) if (child?.Chunk is { } c) Walk(c, false);
        }
        Walk(ws.WorkspotTree.Chunk.RootEntry.Chunk, true);
        return count;
    }

    static CR2WFile Read(byte[] data)
    {
        using var reader = new CR2WReader(new MemoryStream(data));
        reader.ParsingError += e => e is InvalidDefaultValueEventArgs;
        return reader.ReadFile(out var file) == EFileReadErrorCodes.NoError ? file : null;
    }

    static uint Crc32(string text)
    {
        uint crc = 0xFFFFFFFF;
        foreach (var b in Encoding.UTF8.GetBytes(text))
        {
            crc ^= b;
            for (var k = 0; k < 8; k++) crc = (crc & 1) != 0 ? (crc >> 1) ^ 0xEDB88320u : crc >> 1;
        }
        return ~crc;
    }
    public static string IdOf(string path) => path == DancePath ? "dance" : "workspot-" + Crc32(path).ToString("x8");

    static IEnumerable<string> Tokens(string path) =>
        Regex.Split(Path.GetFileNameWithoutExtension(path).ToLowerInvariant(), "[^a-z0-9]+").Where(t => t.Length > 0);
    static bool Matches(string token, string word) =>
        token == word || (token.StartsWith(word) && token[word.Length..].All(char.IsDigit));
    static string CategoryOf(string path)
    {
        var tokens = Tokens(path).ToArray();
        var name = Path.GetFileNameWithoutExtension(path).ToLowerInvariant();
        if (name.Contains("stand") && (name.Contains("idle") || name.Contains("wait") || name.Contains("stand_around"))) return "idles";
        foreach (var (category, words) in Categories)
            if (tokens.Any(t => words.Any(w => Matches(t, w)))) return category;
        return null;
    }

    // Every CName value of a CR2W tree: the clip names a workspot plays are among them.
    static void Names(object o, HashSet<string> into, HashSet<object> seen, int depth = 0)
    {
        if (o == null || depth > 80) return;
        if (o is CName name) { var s = name.GetResolvedText(); if (!string.IsNullOrEmpty(s)) into.Add(s); return; }
        if (o is string || o.GetType().IsPrimitive) return;
        if (!o.GetType().IsValueType && !seen.Add(o)) return;
        var t = o.GetType();
        if (t.GetProperty("DepotPath") != null) return;
        if (t.GetProperty("Chunk") is { } chunk && o is not RedBaseClass) { Names(chunk.GetValue(o), into, seen, depth + 1); return; }
        if (o is IEnumerable seq) { foreach (var v in seq) Names(v, into, seen, depth + 1); return; }
        if (o is RedBaseClass)
            foreach (var p in t.GetProperties().Where(p => p.GetIndexParameters().Length == 0 && p.Name != "Chunk"))
            {
                object v; try { v = p.GetValue(o); } catch { continue; }
                Names(v, into, seen, depth + 1);
            }
    }

    public static int Run(string game, string outJson, string previous, string compare, string report, string exclude, string loopArchive = null)
    {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        var hashes = new HashService(); hashes.Load();
        var archives = new List<RedArchive>();
        foreach (var path in Directory.GetFiles(Path.Combine(game, "archive", "pc"), "*.archive", SearchOption.AllDirectories)
                     .Where(p => !p.Contains(@"\mod\"))
                     .OrderBy(p => p, StringComparer.Ordinal))
        {
            var name = Path.GetFileName(path);
            if (name.StartsWith("lang_") || name.StartsWith("audio_")) continue;
            if (new ArchiveReader().ReadArchive(path, hashes, out var archive) != EFileReadErrorCodes.NoError) throw new InvalidDataException(path);
            archives.Add(archive);
        }
        // Last archive wins for a path, as in the game load order of content then ep1.
        var files = new Dictionary<string, (RedArchive Archive, ulong Key)>(StringComparer.Ordinal);
        foreach (var a in archives)
            foreach (var e in a.Files.Values)
                if (e.FileName != null) files[e.FileName] = (a, e.Key);
        byte[] Fetch(string path)
        {
            if (!files.TryGetValue(path, out var f)) return null;
            using var s = new MemoryStream(); f.Archive.CopyFileToStream(s, f.Key, false); return s.ToArray();
        }
        var clipCache = new Dictionary<string, Dictionary<string, double>>(StringComparer.Ordinal);
        Dictionary<string, double> Clips(string anims)
        {
            if (clipCache.TryGetValue(anims, out var c)) return c;
            c = new Dictionary<string, double>(StringComparer.Ordinal);
            var data = Fetch(anims);
            if (data != null && Read(data)?.RootChunk is animAnimSet set)
                foreach (var h in set.Animations)
                    if (h?.Chunk?.Animation?.Chunk is { } anim) c[anim.Name.GetResolvedText() ?? ""] = anim.Duration;
            return clipCache[anims] = c;
        }

        var excludeList = File.Exists(exclude)
            ? File.ReadAllLines(exclude).Select(l => l.Split('#')[0].Trim()).Where(l => l.Length > 0).ToHashSet(StringComparer.OrdinalIgnoreCase)
            : new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var kept = new List<Entry>();
        var dropped = new List<(string Path, string Reason)>();
        var noDuration = new List<string>();
        var candidates = 0;
        string loopStaging = null;
        if (loopArchive != null)
        {
            loopStaging = Path.Combine(Path.GetTempPath(), "cyberrp-emote-loops-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(loopStaging);
        }
        foreach (var path in files.Keys.Where(p => p.EndsWith(".workspot", StringComparison.OrdinalIgnoreCase)).OrderBy(p => p, StringComparer.Ordinal))
        {
            var file = Read(Fetch(path));
            if (file?.RootChunk is not workWorkspotResource ws || ws.WorkspotTree?.Chunk is not { } tree) continue;
            var playerSets = tree.FinalAnimsets
                .Where(s => s?.Rig.DepotPath.GetResolvedText() is { } rig && PlayerRigs.Contains(rig, StringComparer.OrdinalIgnoreCase))
                .ToList();
            if (playerSets.Count == 0) continue;
            candidates++;
            var lower = path.ToLowerInvariant();
            if (excludeList.Contains(path)) { dropped.Add((path, "liste d'exclusion")); continue; }
            var rule = Excluded.FirstOrDefault(x => lower.Contains(x.Fragment));
            if (rule.Fragment != null) { dropped.Add((path, rule.Reason)); continue; }
            var category = CategoryOf(path);
            if (category == null) { dropped.Add((path, "aucune catégorie reconnue")); continue; }
            var names = new HashSet<string>(StringComparer.Ordinal);
            Names(ws, names, new HashSet<object>(ReferenceEqualityComparer.Instance));
            double seconds = 0;
            foreach (var set in playerSets)
                foreach (var entry in set.Animations?.Cinematics ?? [])
                    if (entry?.AnimSet.DepotPath.GetResolvedText() is { } anims)
                        foreach (var (clip, duration) in Clips(anims))
                            if (names.Contains(clip) && duration > seconds) seconds = duration;
            if (seconds <= 0) { seconds = 5; noDuration.Add(path); }
            var loops = false;
            if (loopArchive != null && MakeLooping(ws) > 0)
            {
                var target = Path.Combine(loopStaging, LoopPath(IdOf(path)));
                Directory.CreateDirectory(Path.GetDirectoryName(target));
                File.WriteAllBytes(target, Write(file));
                loops = true;
            }
            if (category == "idles" && !loops) category = "stand";
            kept.Add(new Entry(IdOf(path), category, path, Math.Round(Math.Min(seconds, 599), 2), loops));
        }
        // Phantom Liberty: without its archives here, keep the ep1 entries of the previous catalogue as they were.
        var carried = 0;
        if (previous != null && File.Exists(previous) && !files.Keys.Any(k => k.StartsWith(@"ep1\", StringComparison.OrdinalIgnoreCase)))
            foreach (var p in JsonDocument.Parse(File.ReadAllText(previous)).RootElement.EnumerateObject())
            {
                var path = p.Value.GetProperty("workspot").GetString();
                if (!path.StartsWith(@"ep1\", StringComparison.OrdinalIgnoreCase)) continue;
                var lower = path.ToLowerInvariant();
                if (excludeList.Contains(path) || Excluded.Any(x => lower.Contains(x.Fragment))) continue;
                var category = CategoryOf(path);
                if (category == null) continue;
                if (category == "idles") category = "stand";
                kept.Add(new Entry(IdOf(path), category, path, p.Value.GetProperty("seconds").GetDouble()));
                carried++;
            }
        kept = kept.OrderBy(e => e.Workspot, StringComparer.Ordinal).ToList();
        var dupes = kept.GroupBy(e => e.Id).Where(g => g.Count() > 1).ToList();
        if (dupes.Count > 0) throw new InvalidDataException("Duplicate ids: " + string.Join(", ", dupes.Select(g => g.Key)));

        var json = new StringBuilder("{\n");
        for (var i = 0; i < kept.Count; i++)
        {
            var e = kept[i];
            json.Append("  ").Append(JsonSerializer.Serialize(e.Id)).Append(": {\"category\": ").Append(JsonSerializer.Serialize(e.Category))
                .Append(", \"workspot\": ").Append(JsonSerializer.Serialize(e.Workspot, new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping }))
                .Append(", \"seconds\": ").Append(e.Seconds.ToString("0.##", CultureInfo.InvariantCulture)).Append(e.Loops ? ", \"loops\": true" : "").Append('}')
                .Append(i + 1 < kept.Count ? ",\n" : "\n");
        }
        json.Append("}\n");
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(outJson)));
        File.WriteAllText(outJson, json.ToString(), new UTF8Encoding(false));
        if (loopArchive != null)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(loopArchive)));
            using (var stream = File.Create(loopArchive))
                if (!new ArchiveWriter(hashes, new WolvenKit.SerilogWrapper()).WriteArchive(new DirectoryInfo(loopStaging), stream)) throw new InvalidDataException("Pack failed");
            if (new ArchiveReader().ReadArchive(loopArchive, hashes, out var packed) != EFileReadErrorCodes.NoError) throw new InvalidDataException("Loop archive unreadable");
            var expected = kept.Count(e => e.Loops);
            if (packed.Files.Count != expected) throw new InvalidDataException($"Loop archive holds {packed.Files.Count} files, {expected} expected");
            Directory.Delete(loopStaging, true);
            Console.WriteLine($"EMOTE LOOPS {expected} -> {loopArchive}");
        }

        if (report != null)
        {
            var r = new StringBuilder("# Rapport du catalogue d'animations\n\n");
            r.Append($"- Workspots rattachés à un squelette de V : {candidates}\n- Gardés : {kept.Count}\n- Écartés : {dropped.Count}\n- Sans durée lisible (5 s) : {noDuration.Count}\n- Phantom Liberty absent du jeu ici, reprises du catalogue précédent : {carried}\n\n## Par catégorie\n\n");
            foreach (var g in kept.GroupBy(e => e.Category).OrderBy(g => g.Key)) r.Append($"- {g.Key} : {g.Count()}\n");
            r.Append("\n## Écartés par raison\n\n");
            foreach (var g in dropped.GroupBy(d => d.Reason).OrderBy(g => g.Key)) r.Append($"- {g.Key} : {g.Count()}\n");
            if (previous != null && File.Exists(previous))
            {
                var old = JsonDocument.Parse(File.ReadAllText(previous)).RootElement.EnumerateObject()
                    .ToDictionary(p => p.Name, p => p.Value.GetProperty("workspot").GetString());
                var ids = kept.Select(e => e.Id).ToHashSet();
                var lost = old.Where(o => !ids.Contains(o.Key)).ToList();
                r.Append($"\n## Anciennes animations absentes ({lost.Count})\n\n");
                foreach (var (id, p) in lost.OrderBy(l => l.Value, StringComparer.Ordinal))
                    r.Append($"- {id} `{p}` : {dropped.FirstOrDefault(d => d.Path == p).Reason ?? (files.ContainsKey(p) ? "plus rattaché à V" : "absent du jeu")}\n");
                r.Append($"\n## Nouvelles animations : {kept.Count(e => !old.ContainsKey(e.Id))}\n");
            }
            if (compare != null && File.Exists(compare))
            {
                var wiki = JsonDocument.Parse(File.ReadAllText(compare)).RootElement;
                var groups = wiki.GetProperty("groups").EnumerateArray().Select(x => x.GetString()).ToArray();
                var rigGroup = wiki.GetProperty("rigGroup").EnumerateArray().Select(x => x.GetInt32()).ToArray();
                var wikiPlayer = wiki.GetProperty("rows").EnumerateArray()
                    .Where(row => groups[rigGroup[row[1].GetInt32()]] is "player_man" or "player_woman")
                    .Select(row => row[0].GetString()).ToHashSet(StringComparer.OrdinalIgnoreCase);
                var ours = kept.Select(e => e.Workspot).ToHashSet(StringComparer.OrdinalIgnoreCase);
                var oursCandidates = ours.Concat(dropped.Select(d => d.Path)).ToHashSet(StringComparer.OrdinalIgnoreCase);
                r.Append($"\n## Comparaison avec punkmp\n\n- Animations de V chez punkmp : {wikiPlayer.Count}\n- Présentes chez punkmp et gardées ici : {wikiPlayer.Count(ours.Contains)}\n");
                var missing = wikiPlayer.Where(p => !oursCandidates.Contains(p)).OrderBy(p => p, StringComparer.Ordinal).ToList();
                r.Append($"- Chez punkmp mais pas vues ici comme animations de V : {missing.Count}\n");
                foreach (var p in missing) r.Append($"  - `{p}`\n");
                var extra = ours.Where(p => !wikiPlayer.Contains(p)).OrderBy(p => p, StringComparer.Ordinal).ToList();
                r.Append($"- Gardées ici mais absentes chez punkmp : {extra.Count}\n");
                foreach (var p in extra) r.Append($"  - `{p}`\n");
            }
            r.Append("\n## Écartés (détail)\n\n");
            foreach (var (p, reason) in dropped) r.Append($"- `{p}` : {reason}\n");
            if (noDuration.Count > 0) { r.Append("\n## Sans durée lisible\n\n"); foreach (var p in noDuration) r.Append($"- `{p}`\n"); }
            File.WriteAllText(report, r.ToString(), new UTF8Encoding(false));
        }
        Console.WriteLine($"EMOTES candidates={candidates} carried={carried} kept={kept.Count} dropped={dropped.Count} noDuration={noDuration.Count}");
        return 0;
    }
}

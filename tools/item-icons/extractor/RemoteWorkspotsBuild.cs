using System.Security.Cryptography;
using System.Text.Json;
using WolvenKit.Common.Services;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.CR2W;
using WolvenKit.RED4.Types;

namespace ItemIconExtractor;

// CyberMP shows other players as NPC puppets (Character.Rogue for instance), whose skeleton is man_base or
// woman_base. Emote and interaction workspots only carry animations for the player skeletons, so on a remote
// puppet the workspot never becomes active (frozen pose or T-pose). This writes a copy of each workspot
// CyberRP plays, with NPC skeleton entries that reuse the player animations, under cyberrp\remote\.
internal static class RemoteWorkspotsBuild
{
    const string Prefix = @"cyberrp\remote\";
    const string PlayerMan = @"base\characters\entities\player\player_man_skeleton.rig";
    const string PlayerWoman = @"base\characters\entities\player\player_woman_skeleton.rig";
    const string NpcMan = @"base\characters\base_entities\man_base\man_base.rig";
    const string NpcWoman = @"base\characters\base_entities\woman_base\woman_base.rig";

    static CR2WFile Read(byte[] data)
    {
        using var reader = new CR2WReader(new MemoryStream(data));
        reader.ParsingError += e => e is InvalidDefaultValueEventArgs;
        if (reader.ReadFile(out var file) != EFileReadErrorCodes.NoError) throw new InvalidDataException("CR2W read failed");
        return file;
    }
    static byte[] Write(workWorkspotResource resource)
    {
        using var stream = new MemoryStream();
        using (var writer = new CR2WWriter(stream, System.Text.Encoding.UTF8, true)) writer.WriteFile(new CR2WFile { RootChunk = resource });
        return stream.ToArray();
    }
    static void Check(bool condition, string message) { if (!condition) throw new InvalidDataException(message); }
    static string RigOf(workWorkspotAnimsetEntry e) => e.Rig.DepotPath.GetResolvedText() ?? "";

    /// Same rule as remoteWorkspotPath in resources/cyberrp/shared/emotes.ts.
    public static string RemotePath(string path) => Prefix + path.ToLowerInvariant();

    static workWorkspotAnimsetEntry CopyFor(workWorkspotAnimsetEntry source, string rig)
    {
        var copy = new workWorkspotAnimsetEntry { Rig = new CResourceAsyncReference<animRig>(rig) };
        foreach (var a in source.Animations.Cinematics)
            copy.Animations.Cinematics.Add(new animAnimSetupEntry { Priority = a.Priority, AnimSet = new CResourceAsyncReference<animAnimSet>(a.AnimSet.DepotPath) });
        foreach (var h in source.LoadingHandles) copy.LoadingHandles.Add(new CResourceReference<animAnimSet>(h.DepotPath));
        return copy;
    }

    /// Adds man_base and woman_base entries built from the player entries. False when the workspot has no player entry.
    public static bool AddNpcRigs(workWorkspotResource ws)
    {
        var tree = ws.WorkspotTree.Chunk;
        var man = tree.FinalAnimsets.FirstOrDefault(e => RigOf(e).Equals(PlayerMan, StringComparison.OrdinalIgnoreCase));
        var woman = tree.FinalAnimsets.FirstOrDefault(e => RigOf(e).Equals(PlayerWoman, StringComparison.OrdinalIgnoreCase));
        if (man == null && woman == null) return false;
        foreach (var (rig, source) in new[] { (NpcMan, man ?? woman!), (NpcWoman, woman ?? man!) })
        {
            if (tree.FinalAnimsets.Any(e => RigOf(e).Equals(rig, StringComparison.OrdinalIgnoreCase))) continue;
            tree.FinalAnimsets.Add(CopyFor(source, rig));
        }
        tree.DisableAutoAnimsetGeneraion = true;
        return true;
    }

    public static int Run(string game, string resource)
    {
        var hashes = new HashService(); hashes.Load();
        var shared = Path.Combine(resource, "shared");
        var catalogue = JsonDocument.Parse(File.ReadAllText(Path.Combine(shared, "workspot-emotes.json"))).RootElement;
        var interactions = JsonDocument.Parse(File.ReadAllText(Path.Combine(shared, "interactions.json"))).RootElement;
        var wanted = new SortedSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var emote in catalogue.EnumerateObject())
        {
            wanted.Add(emote.Value.GetProperty("workspot").GetString()!);
            if (emote.Value.TryGetProperty("loops", out var loops) && loops.GetBoolean())
                wanted.Add(@"cyberrp\workspots\loop\" + emote.Name + ".workspot");
        }
        foreach (var group in new[] { "places", "consumables" })
            foreach (var entry in interactions.GetProperty(group).EnumerateObject())
                wanted.Add(entry.Value.GetProperty("workspot").GetString()!);

        var index = new Dictionary<string, (WolvenKit.RED4.Archive.Archive Archive, ulong Key)>(StringComparer.OrdinalIgnoreCase);
        void Index(string path)
        {
            Check(new ArchiveReader().ReadArchive(path, hashes, out var archive) == EFileReadErrorCodes.NoError, "Archive read failed: " + path);
            foreach (var entry in archive.Files.Values)
                if (entry.FileName is { } name && wanted.Contains(name)) index[name] = (archive, entry.Key);
        }
        foreach (var dir in new[] { Path.Combine(game, "archive", "pc", "content"), Path.Combine(game, "archive", "pc", "ep1") })
            if (Directory.Exists(dir))
                foreach (var path in Directory.GetFiles(dir, "*.archive").Order())
                    if (!Path.GetFileName(path).StartsWith("lang_") && !Path.GetFileName(path).StartsWith("audio_")) Index(path);
        // CyberRP's own copies win over any game file of the same path.
        Index(Path.Combine(resource, "emotes", "cyberrp_emote_loops.archive"));
        Index(Path.Combine(resource, "interactions", "cyberrp_interactions.archive"));

        var output = Path.Combine(resource, "emotes");
        var staging = Path.Combine(output, "source-remote");
        if (Directory.Exists(staging)) Directory.Delete(staging, true);
        var expected = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);
        var missing = new List<string>();
        foreach (var path in wanted)
        {
            if (!index.TryGetValue(path, out var source)) { missing.Add(path); continue; }
            using var stream = new MemoryStream();
            source.Archive.CopyFileToStream(stream, source.Key, false);
            var ws = (workWorkspotResource)Read(stream.ToArray()).RootChunk;
            Check(AddNpcRigs(ws), "No player skeleton in " + path);
            var bytes = Write(ws);
            var target = RemotePath(path);
            expected[target] = bytes;
            var file = Path.Combine(staging, target);
            Directory.CreateDirectory(Path.GetDirectoryName(file)!);
            File.WriteAllBytes(file, bytes);
        }
        // Phantom Liberty workspots need its archives: without them, those emotes keep their player-only file.
        Check(missing.All(m => m.StartsWith(@"ep1\", StringComparison.OrdinalIgnoreCase)), "Missing workspots: " + string.Join(", ", missing.Where(m => !m.StartsWith(@"ep1\", StringComparison.OrdinalIgnoreCase))));
        if (missing.Count > 0) Console.WriteLine($"SKIPPED {missing.Count} Phantom Liberty workspots (archives not installed)");
        var covered = wanted.Where(w => !missing.Contains(w)).Select(w => w.ToLowerInvariant()).Order(StringComparer.Ordinal).ToArray();
        File.WriteAllText(Path.Combine(shared, "remote-workspots.json"), JsonSerializer.Serialize(covered, new JsonSerializerOptions { WriteIndented = true }) + "\n");

        var archivePath = Path.Combine(output, "cyberrp_emote_remote.archive");
        using (var stream = File.Create(archivePath))
            Check(new ArchiveWriter(hashes, new WolvenKit.SerilogWrapper()).WriteArchive(new DirectoryInfo(staging), stream), "Pack failed");
        Check(new ArchiveReader().ReadArchive(archivePath, hashes, out var packed) == EFileReadErrorCodes.NoError, "Packed archive read failed");
        Check(packed.Files.Count == expected.Count, "Wrong packed file count");
        foreach (var entry in packed.Files.Values)
        {
            Check(entry.FileName is { } n && expected.ContainsKey(n), "Unexpected packed path: " + entry.FileName);
            using var stream = new MemoryStream(); packed.CopyFileToStream(stream, entry.Key, false);
            var bytes = stream.ToArray();
            Check(bytes.SequenceEqual(expected[entry.FileName!]), "Packed bytes differ: " + entry.FileName);
            var rigs = ((workWorkspotResource)Read(bytes).RootChunk).WorkspotTree.Chunk.FinalAnimsets.Select(RigOf).ToArray();
            Check(rigs.Contains(NpcMan, StringComparer.OrdinalIgnoreCase) && rigs.Contains(NpcWoman, StringComparer.OrdinalIgnoreCase), "NPC skeletons missing: " + entry.FileName);
        }
        Directory.Delete(staging, true);
        Console.WriteLine($"PASS {expected.Count} remote workspots; {new FileInfo(archivePath).Length} bytes; SHA256={Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(archivePath)))}");
        return 0;
    }
}

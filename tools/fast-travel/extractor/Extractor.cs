using System.Globalization;
using System.Text;
using System.Text.Json;
using WolvenKit.Common.Services;
using WolvenKit.RED4.Archive.Buffer;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.Types;
using RedArchive = WolvenKit.RED4.Archive.Archive;

namespace FastTravel;

/// <summary>
/// Writes resources/cyberrp/shared/fast-travel-points.json: every fast travel data terminal placed in the
/// world (metro stations left out), with its English and French name, its top-level district and the
/// arrival marker next to it. See ../README.md for the rules.
/// </summary>
public static class Extractor
{
    const string OutFile = @"resources\cyberrp\shared\fast-travel-points.json";
    const string RecordPrefix = "FastTravelPoints.";
    // The world sectors that place fast travel devices reference one of the templates of this folder.
    static readonly byte[] DeviceFolder = Encoding.ASCII.GetBytes(@"base\gameplay\devices\fast_travel\");
    // The arrival marker of a terminal is a static marker node of the always-loaded sectors, about 1 m away.
    const double MaxMarkerDistance = 3.0;

    static readonly List<RedArchive> archives = [];

    record Terminal(string Record, double X, double Y, double Z, string Sector);
    record Point(string Id, string Name, string NameFr, string District, string DistrictFr, double X, double Y, double Z);

    public static int Run(Options opts)
    {
        Console.WriteLine($"Game: {opts.Game}\nWolvenKit: {opts.WolvenKit}\nRepo: {opts.Repo}");
        var hashes = new HashService();
        hashes.Load();
        Console.WriteLine("Loading TweakDB...");
        new TweakDBService(hashes).LoadDB(Path.Combine(opts.Game, "r6", "cache", "tweakdb.bin")).Wait();
        var records = new Dictionary<string, gamedataFastTravelPoint_Record>();
        foreach (var id in TweakDBService.GetRecords())
        {
            var name = id.GetResolvedText();
            if (name == null || !name.StartsWith(RecordPrefix)) continue;
            if (TweakDBService.GetRecord(id) is gamedataFastTravelPoint_Record r && !r.SubwayStation) records[name] = r;
        }
        Console.WriteLine($"Data terminal records: {records.Count}");

        LoadArchives(opts.Game, hashes);
        var en = LoadTexts("en-us");
        var fr = LoadTexts("fr-fr");

        var terminals = new List<Terminal>();
        var markers = new List<(string Name, double X, double Y, double Z)>();
        var sectors = 0;
        foreach (var a in archives)
            foreach (var f in a.Files.Values)
            {
                var path = f.FileName;
                if (path == null || !path.EndsWith(".streamingsector")) continue;
                var alwaysLoaded = Path.GetFileName(path).StartsWith("always_loaded");
                var bytes = Read(a, f.Key);
                if (!alwaysLoaded && bytes.AsSpan().IndexOf(DeviceFolder) < 0) continue;
                sectors++;
                if (Parse(bytes, path).RootChunk is not worldStreamingSector sector) continue;
                foreach (var info in (worldNodeDataBuffer)sector.NodeData.Data)
                {
                    var node = sector.Nodes[(int)(ulong)info.NodeIdx].Chunk;
                    var p = info.Transform.Position;
                    double x = (float)p.X, y = (float)p.Y, z = (float)p.Z;
                    if (alwaysLoaded && node is worldStaticMarkerNode m && m.DebugName.GetResolvedText() is string dn && dn.Contains("term", StringComparison.OrdinalIgnoreCase))
                        markers.Add((dn, x, y, z));
                    if (node is worldEntityNode e && e.InstanceData?.Chunk?.Buffer?.Data is RedPackage package)
                        foreach (var term in package.Chunks.OfType<DataTerm>())
                            if (term.LinkedFastTravelPoint?.Chunk?.PointRecord.GetResolvedText() is string rec && records.ContainsKey(rec))
                                terminals.Add(new Terminal(rec, x, y, z, path));
                }
            }
        Console.WriteLine($"Sectors read: {sectors}, terminals placed: {terminals.Count}, terminal markers: {markers.Count}");

        var points = new List<Point>();
        foreach (var t in terminals.GroupBy(t => t.Record).Select(g => g.First()))
        {
            var r = records[t.Record];
            var marker = markers.MinBy(m => Dist(t, m.X, m.Y, m.Z));
            var d = Dist(t, marker.X, marker.Y, marker.Z);
            if (d > MaxMarkerDistance)
                throw new InvalidDataException($"{t.Record}: no arrival marker within {MaxMarkerDistance} m (nearest {marker.Name} at {d:F1} m)");
            var district = TopDistrict(r.District);
            var districtKey = (string)district.LocalizedName;
            points.Add(new Point(
                t.Record[RecordPrefix.Length..],
                Text(en, r.DisplayName, t.Record), Text(fr, r.DisplayName, t.Record),
                Text(en, districtKey, t.Record), Text(fr, districtKey, t.Record),
                Math.Round(marker.X, 2), Math.Round(marker.Y, 2), Math.Round(marker.Z, 2)));
        }
        var missing = records.Keys.Where(k => !points.Any(p => RecordPrefix + p.Id == k)).Order().ToList();
        Console.WriteLine($"Records not placed in the world ({missing.Count}): {string.Join(", ", missing)}");

        var sorted = points.OrderBy(p => p.District, StringComparer.Ordinal).ThenBy(p => p.Name, StringComparer.Ordinal).ThenBy(p => p.Id, StringComparer.Ordinal);
        var json = JsonSerializer.Serialize(sorted.Select(p => new
        {
            id = p.Id,
            name = p.Name,
            nameFr = p.NameFr,
            district = p.District,
            districtFr = p.DistrictFr,
            position = new { x = p.X, y = p.Y, z = p.Z },
        }), new JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
        var target = Path.Combine(opts.Repo, OutFile);
        File.WriteAllText(target, json.Replace("\r\n", "\n") + "\n", new UTF8Encoding(false));
        foreach (var g in points.GroupBy(p => p.District).OrderBy(g => g.Key)) Console.WriteLine($"  {g.Key}: {g.Count()}");
        Console.WriteLine($"Wrote {points.Count} points to {target}");
        foreach (var a in archives) a.Dispose();
        return 0;
    }

    static double Dist(Terminal t, double x, double y, double z) =>
        Math.Sqrt((t.X - x) * (t.X - x) + (t.Y - y) * (t.Y - y) + (t.Z - z) * (t.Z - z));

    // The district of a record, followed up its parentDistrict chain (Little China → Watson).
    static gamedataDistrict_Record TopDistrict(TweakDBID id)
    {
        var district = (gamedataDistrict_Record)TweakDBService.GetRecord(id);
        while (district.ParentDistrict != TweakDBID.Empty && TweakDBService.GetRecord(district.ParentDistrict) is gamedataDistrict_Record parent)
            district = parent;
        return district;
    }

    // "LocKey#123" or "LocKey#secondary_key" → its onscreens text; anything else must already be text.
    static string Text(Dictionary<string, string> texts, string key, string record)
    {
        if (key == null || !key.StartsWith("LocKey#")) throw new InvalidDataException($"{record}: not a localization key: {key}");
        if (texts.TryGetValue(key["LocKey#".Length..], out var text) && text.Length > 0) return text;
        throw new InvalidDataException($"{record}: {key} has no text");
    }

    // Every onscreens file of a language (onscreens.json and onscreens_final.json), by primary and secondary key.
    static Dictionary<string, string> LoadTexts(string language)
    {
        var texts = new Dictionary<string, string>();
        var folder = $@"base\localization\{language}\onscreens\";
        foreach (var a in archives)
            foreach (var f in a.Files.Values)
            {
                if (f.FileName == null || !f.FileName.StartsWith(folder) || !f.FileName.EndsWith(".json")) continue;
                if (Parse(Read(a, f.Key), f.FileName).RootChunk is not JsonResource { Root.Chunk: localizationPersistenceOnScreenEntries list }) continue;
                foreach (var e in list.Entries)
                {
                    var text = (string)e.FemaleVariant is { Length: > 0 } female ? female : (string)e.MaleVariant ?? "";
                    texts[((ulong)e.PrimaryKey).ToString(CultureInfo.InvariantCulture)] = text;
                    if ((string)e.SecondaryKey is { Length: > 0 } secondary) texts[secondary] = text;
                }
            }
        Console.WriteLine($"Texts {language}: {texts.Count}");
        if (texts.Count == 0) throw new InvalidDataException($"No onscreens text for {language}: is the {language} text language installed?");
        return texts;
    }

    static void LoadArchives(string game, HashService hashes)
    {
        foreach (var file in Directory.GetFiles(Path.Combine(game, "archive", "pc"), "*.archive", SearchOption.AllDirectories).Order(StringComparer.OrdinalIgnoreCase))
        {
            var n = Path.GetFileName(file);
            if (n.StartsWith("audio_") || n.EndsWith("_voice.archive") || file.Contains(Path.DirectorySeparatorChar + "mod" + Path.DirectorySeparatorChar)) continue;
            if (n.StartsWith("lang_") && !n.StartsWith("lang_en_") && !n.StartsWith("lang_fr_")) continue;
            if (new ArchiveReader().ReadArchive(file, hashes, out var a) == EFileReadErrorCodes.NoError) archives.Add(a);
        }
        Console.WriteLine($"Archives: {archives.Count}");
    }

    static byte[] Read(RedArchive a, ulong hash)
    {
        using var ms = new MemoryStream();
        a.CopyFileToStream(ms, hash, false);
        return ms.ToArray();
    }

    static CR2WFile Parse(byte[] bytes, string path)
    {
        using var ms = new MemoryStream(bytes);
        using var reader = new CR2WReader(ms);
        // WolvenKit 10 beta does not know every field of game 2.x sectors; the unknown ones are not read here.
        reader.ParsingError += _ => true;
        if (reader.ReadFile(out var file) != EFileReadErrorCodes.NoError || file == null) throw new InvalidDataException("CR2W read failed: " + path);
        return file;
    }
}

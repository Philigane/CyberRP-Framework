using System.Text;
using System.Text.Json;
using WolvenKit.Common.Services;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.Types;
using RedArchive = WolvenKit.RED4.Archive.Archive;

namespace WorldMapPoints;

/// <summary>
/// Writes tools/world-map-points/.out/poi-mappins.json: every point of interest cooked into
/// 03_night_city.poimappins, with the map variant of its journal entry. ../build.mjs turns it into
/// resources/cyberrp/shared/world-map-points.json. See ../README.md for the rules.
/// </summary>
public static class Extractor
{
    const string OutFile = @"tools\world-map-points\.out\poi-mappins.json";
    const string PoiFile = @"base\worlds\03_night_city\_compiled\default\03_night_city.poimappins";
    const string JournalFile = @"base\journal\cooked_journal.journal";
    // The cooked mappins name their journal entry by this hash of its path ("points_of_interest/service_points/...").
    const uint JournalPathSeed = 0x5EEDBA5E;

    static readonly List<RedArchive> archives = [];

    public static int Run(Options opts)
    {
        Console.WriteLine($"Game: {opts.Game}\nWolvenKit: {opts.WolvenKit}\nRepo: {opts.Repo}");
        var hashes = new HashService();
        hashes.Load();
        LoadArchives(opts.Game, hashes);

        if (Parse(Find(JournalFile)).RootChunk is not gameJournalResource { Entry.Chunk: gameJournalEntry root })
            throw new InvalidDataException(JournalFile + " has no journal root");
        var entries = new Dictionary<uint, (string Path, gameJournalEntry Entry)>();
        Walk(root, "", entries);
        Console.WriteLine($"Journal entries: {entries.Count}");

        if (Parse(Find(PoiFile)).RootChunk is not gamePointOfInterestMappinResource poi)
            throw new InvalidDataException(PoiFile + " is not a point of interest mappin resource");
        var rows = new List<object>();
        var unknown = 0;
        foreach (var d in poi.CookedData)
        {
            if (!entries.TryGetValue((uint)d.JournalPathHash, out var e) || e.Entry is not gameJournalPointOfInterestMappin pin)
            {
                unknown++;
                continue;
            }
            var (variant, phase) = pin.MappinData?.TypedVariant?.Chunk switch
            {
                gamemappinsCommonVariant c => (c.Variant.ToString(), (string)null),
                gamemappinsPhaseVariant p => (p.Variant.ToString(), p.Phase.ToString()),
                _ => (null, null),
            };
            if (variant == null)
            {
                unknown++;
                continue;
            }
            rows.Add(new { path = e.Path, variant, phase, x = (double)(float)d.Position.X, y = (double)(float)d.Position.Y, z = (double)(float)d.Position.Z });
        }
        Console.WriteLine($"Points of interest: {poi.CookedData.Count}, kept {rows.Count}, without a journal variant {unknown}");

        var target = Path.Combine(opts.Repo, OutFile);
        Directory.CreateDirectory(Path.GetDirectoryName(target));
        File.WriteAllText(target, JsonSerializer.Serialize(rows, new JsonSerializerOptions { WriteIndented = true }).Replace("\r\n", "\n") + "\n", new UTF8Encoding(false));
        Console.WriteLine($"Wrote {target}");
        foreach (var a in archives) a.Dispose();
        return 0;
    }

    // Journal paths join the entry ids with '/', the root folder left out.
    static void Walk(gameJournalEntry entry, string parent, Dictionary<uint, (string, gameJournalEntry)> entries)
    {
        foreach (var child in (entry as gameJournalContainerEntry)?.Entries ?? [])
        {
            if (child.Chunk is not gameJournalEntry e) continue;
            var path = parent.Length == 0 ? (string)e.Id : parent + "/" + (string)e.Id;
            entries[Murmur3(path, JournalPathSeed)] = (path, e);
            Walk(e, path, entries);
        }
    }

    static uint Murmur3(string text, uint seed)
    {
        var data = Encoding.UTF8.GetBytes(text);
        const uint c1 = 0xcc9e2d51, c2 = 0x1b873593;
        var h = seed;
        var blocks = data.Length / 4;
        for (var i = 0; i < blocks; i++)
        {
            var k = BitConverter.ToUInt32(data, i * 4) * c1;
            k = ((k << 15) | (k >> 17)) * c2;
            h ^= k;
            h = ((h << 13) | (h >> 19)) * 5 + 0xe6546b64;
        }
        uint t = 0;
        var tail = blocks * 4;
        switch (data.Length & 3)
        {
            case 3: t ^= (uint)data[tail + 2] << 16; goto case 2;
            case 2: t ^= (uint)data[tail + 1] << 8; goto case 1;
            case 1:
                t ^= data[tail];
                t *= c1;
                t = ((t << 15) | (t >> 17)) * c2;
                h ^= t;
                break;
        }
        h ^= (uint)data.Length;
        h ^= h >> 16;
        h *= 0x85ebca6b;
        h ^= h >> 13;
        h *= 0xc2b2ae35;
        h ^= h >> 16;
        return h;
    }

    static void LoadArchives(string game, HashService hashes)
    {
        foreach (var file in Directory.GetFiles(Path.Combine(game, "archive", "pc", "content"), "basegame_*.archive").Order(StringComparer.OrdinalIgnoreCase))
            if (new ArchiveReader().ReadArchive(file, hashes, out var a) == EFileReadErrorCodes.NoError) archives.Add(a);
        Console.WriteLine($"Archives: {archives.Count}");
    }

    static byte[] Find(string path)
    {
        foreach (var a in archives)
            foreach (var f in a.Files.Values)
                if (f.FileName == path)
                {
                    using var ms = new MemoryStream();
                    a.CopyFileToStream(ms, f.Key, false);
                    return ms.ToArray();
                }
        throw new FileNotFoundException(path + " is in no game archive");
    }

    static CR2WFile Parse(byte[] bytes)
    {
        using var ms = new MemoryStream(bytes);
        using var reader = new CR2WReader(ms);
        // WolvenKit 10 beta does not know every field of game 2.x files; the unknown ones are not read here.
        reader.ParsingError += _ => true;
        if (reader.ReadFile(out var file) != EFileReadErrorCodes.NoError || file == null) throw new InvalidDataException("CR2W read failed");
        return file;
    }
}

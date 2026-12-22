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

public record Icon(string Atlas, string Part)
{
    public string FileBase => Sanitize(Path.GetFileNameWithoutExtension(Atlas)) + "__" + Sanitize(Part);
    static string Sanitize(string s) => Regex.Replace(s, "[^A-Za-z0-9_.-]", "_");
}

public record Resolved(Icon Icon, string Rule);

public static class Extractor
{
    const string FallbackAtlas = @"base\gameplay\gui\common\icons\atlas_inventory_fallback.inkatlas";

    static readonly Dictionary<string, Icon> Icons = new(StringComparer.Ordinal);
    static string[] iconNames = [];

    public static int Run(Options opts)
    {
        Console.WriteLine($"Game: {opts.Game}\nWolvenKit: {opts.WolvenKit}\nOut: {opts.Out}");
        var hashes = new HashService();
        hashes.Load();
        Console.WriteLine("Loading TweakDB (about 2 minutes)...");
        new TweakDBService(hashes).LoadDB(Path.Combine(opts.Game, "r6", "cache", "tweakdb.bin")).Wait();

        if (opts.HolsterMeshes) return HolsterDump.Run(opts, hashes);
        if (opts.Vehicles) return VehicleDump.Run(opts, hashes);
        if (opts.Items) return ItemDump.Run(opts, hashes);

        IndexIcons();
        Console.WriteLine($"UIIcon records: {Icons.Count}");

        var records = new SortedDictionary<string, (string Type, Resolved R)>(StringComparer.Ordinal);
        var unresolved = new SortedDictionary<string, string>(StringComparer.Ordinal);
        var diag = new List<string> { "record\ttype\titemType\tentityName\tappearanceName\tappearanceResourceName\ticonPath" };
        foreach (var id in TweakDBService.GetRecords())
        {
            var name = id.GetResolvedText();
            if (name == null || !name.StartsWith("Items.", StringComparison.Ordinal)) continue;
            if (TweakDBService.GetRecord(id) is not gamedataItem_Record item) continue;
            var type = TypeName(item);
            var r = Resolve(item, name, 0);
            if (r != null) records[name] = (type, r);
            else
            {
                unresolved[name] = type;
                diag.Add($"{name}\t{type}\t{Text(item.ItemType)}\t{Text(item.EntityName)}\t{Text(item.AppearanceName)}\t{Text(item.AppearanceResourceName)}\t{Text(item.IconPath)}");
            }
        }

        Directory.CreateDirectory(opts.Out);
        File.WriteAllLines(Path.Combine(opts.Out, "unresolved.tsv"), diag);

        var stats = records.Values.GroupBy(v => v.Type + " / " + v.R.Rule).OrderBy(g => g.Key);
        foreach (var g in stats) Console.WriteLine($"  {g.Key}: {g.Count()}");
        foreach (var g in unresolved.GroupBy(u => u.Value).OrderBy(g => g.Key)) Console.WriteLine($"  {g.Key} / unresolved: {g.Count()}");
        Console.WriteLine($"Resolved {records.Count}, unresolved {unresolved.Count}");

        var needed = records.Values.Select(v => v.R.Icon).Distinct().ToList();
        Console.WriteLine($"Distinct icons: {needed.Count}");
        var written = ExtractPngs(opts, hashes, needed);

        var map = new
        {
            records = records.Where(kv => written.Contains(kv.Value.R.Icon)).ToDictionary(
                kv => kv.Key,
                kv => new { png = kv.Value.R.Icon.FileBase + ".png", type = kv.Value.Type, rule = kv.Value.R.Rule }),
            unresolved = unresolved.Concat(records.Where(kv => !written.Contains(kv.Value.R.Icon)).Select(kv => KeyValuePair.Create(kv.Key, kv.Value.Type)))
                .OrderBy(kv => kv.Key, StringComparer.Ordinal).ToDictionary(kv => kv.Key, kv => kv.Value),
        };
        File.WriteAllText(Path.Combine(opts.Out, "map.json"), JsonSerializer.Serialize(map, new JsonSerializerOptions { WriteIndented = true }));
        Console.WriteLine($"Wrote {written.Count} PNG and map.json to {opts.Out}");
        return 0;
    }

    static void IndexIcons()
    {
        foreach (var id in TweakDBService.GetRecords())
        {
            var name = id.GetResolvedText();
            if (name == null || !name.StartsWith("UIIcon.", StringComparison.Ordinal)) continue;
            if (TweakDBService.GetRecord(id) is not gamedataUIIcon_Record ui) continue;
            var atlas = ui.AtlasResourcePath.DepotPath.GetResolvedText();
            var part = Text(ui.AtlasPartName);
            if (string.IsNullOrEmpty(atlas) || string.IsNullOrEmpty(part) || atlas == FallbackAtlas) continue;
            Icons[name.Substring("UIIcon.".Length)] = new Icon(atlas, part);
        }
        iconNames = Icons.Keys.OrderBy(k => k, StringComparer.Ordinal).ToArray();
    }

    static Resolved Resolve(gamedataItem_Record item, string recordName, int depth)
    {
        Resolved Try(string key, string rule) =>
            !string.IsNullOrEmpty(key) && Icons.TryGetValue(key, out var icon) ? new Resolved(icon, rule) : null;

        var iconPath = Text(item.IconPath);
        var r = Try(iconPath, "iconPath");
        if (r != null) return r;

        var entity = Text(item.EntityName);
        var appearance = Text(item.AppearanceName);
        var shortName = recordName != null && recordName.StartsWith("Items.") ? recordName.Substring(6) : null;
        if (item is gamedataClothing_Record && appearance != null)
        {
            // clothing_<entity>_<appearance>_<Gender>_ ; full outfits use the outfit_ prefix.
            foreach (var cat in new[] { "clothing", "outfit" })
            {
                var stem = $"{cat}_{entity}_{appearance}_";
                r = Try(stem + "Female_", "clothing") ?? Try(stem + "Male_", "clothing") ?? Prefix(stem, "clothing");
                if (r != null) return r;
            }
            // Same appearance shown on another entity (e.g. a folded quest jacket).
            r = Contains(["clothing_", "outfit_"], "_" + appearance + "_", "clothing");
            if (r != null) return r;
        }
        if (item is gamedataWeaponItem_Record)
        {
            var stem = $"weapon_{Text(item.AppearanceResourceName)}_{appearance ?? "None"}__";
            foreach (var tag in item.VisualTags ?? [])
                if ((r = Try(stem + Text(tag), "weapon")) != null) return r;
            r = Try(stem + "Default", "weapon") ?? Prefix(stem, "weapon");
            if (r != null) return r;
            // Base_<Name> templates: the default look of the matching preset.
            if (shortName != null && shortName.StartsWith("Base_"))
            {
                var preset = "weapon_Preset_" + shortName.Substring(5) + "_";
                r = Try(preset + "Default_None__Default", "weapon-base") ?? Prefix(preset + "Default_None__", "weapon-base") ?? Prefix(preset, "weapon-base");
                if (r != null) return r;
            }
        }
        if (item is gamedataItemRecipe_Record recipe && depth < 4
            && TweakDBService.GetRecord(recipe.CraftingResult) is gamedataCraftingResult_Record result
            && TweakDBService.GetRecord(result.Item) is gamedataItem_Record crafted)
        {
            r = Resolve(crafted, result.Item.GetResolvedText(), depth + 1);
            if (r != null) return r with { Rule = "recipe" };
        }
        r = Try(shortName, "name");
        if (r != null) return r;
        // World props and junk: undefined_<entity>_<appearance or None>_
        if (entity != null)
        {
            r = Try($"undefined_{entity}_{appearance ?? "None"}_", "undefined") ?? Prefix($"undefined_{entity}_", "undefined");
            if (r != null) return r;
        }
        // Shards and other readables have no own icon: the generic shard picture.
        if (Text(item.ItemType) == "ItemType.Gen_Readable")
            return Try("undefined_shard_None_", "generic-shard");
        return null;
    }

    // An icon starting with one of the prefixes and containing the fragment, preferring Female, then non-TPP.
    static Resolved Contains(string[] prefixes, string fragment, string rule)
    {
        var hits = iconNames.Where(n => prefixes.Any(p => n.StartsWith(p, StringComparison.Ordinal)) && n.Contains(fragment, StringComparison.Ordinal))
            .OrderBy(n => n.Contains("TPP") ? 1 : 0).ThenBy(n => n.Contains("_Female_") ? 0 : 1).ThenBy(n => n, StringComparer.Ordinal)
            .FirstOrDefault();
        return hits == null ? null : new Resolved(Icons[hits], rule);
    }

    // First icon whose name starts with the stem, preferring non-TPP variants.
    static Resolved Prefix(string stem, string rule)
    {
        var i = Array.BinarySearch(iconNames, stem, StringComparer.Ordinal);
        if (i < 0) i = ~i;
        string best = null;
        for (; i < iconNames.Length && iconNames[i].StartsWith(stem, StringComparison.Ordinal); i++)
        {
            if (best == null || (best.Contains("TPP") && !iconNames[i].Contains("TPP"))) best = iconNames[i];
        }
        return best == null ? null : new Resolved(Icons[best], rule);
    }

    internal static HashSet<Icon> ExtractPngs(Options opts, HashService hashes, List<Icon> needed)
    {
        var pc = Path.Combine(opts.Game, "archive", "pc");
        var archives = new List<RedArchive>();
        foreach (var file in Directory.GetFiles(pc, "*.archive", SearchOption.AllDirectories))
        {
            var n = Path.GetFileName(file);
            if (n.StartsWith("lang_") || n.StartsWith("audio_") || file.Contains(Path.DirectorySeparatorChar + "mod" + Path.DirectorySeparatorChar)) continue;
            if (new ArchiveReader().ReadArchive(file, hashes, out var a) == EFileReadErrorCodes.NoError) archives.Add(a);
        }

        CR2WFile Load(string depotPath)
        {
            var h = Fnv1a64(depotPath);
            foreach (var a in archives)
            {
                if (!a.Files.ContainsKey(h)) continue;
                using var ms = new MemoryStream();
                a.CopyFileToStream(ms, h, false);
                ms.Position = 0;
                using var reader = new CR2WReader(ms);
                return reader.ReadFile(out var f) == WolvenKit.RED4.Archive.IO.EFileReadErrorCodes.NoError ? f : null;
            }
            return null;
        }

        var pngDir = Path.Combine(opts.Out, "png");
        if (Directory.Exists(pngDir)) Directory.Delete(pngDir, true);
        Directory.CreateDirectory(pngDir);
        var written = new HashSet<Icon>();
        foreach (var group in needed.GroupBy(i => i.Atlas).OrderBy(g => g.Key))
        {
            if (Load(group.Key)?.RootChunk is not inkTextureAtlas atlas) { Console.WriteLine($"  ! atlas not found: {group.Key}"); continue; }
            // Use the slot with the largest texture.
            (inkTextureSlot slot, CR2WFile tex, int w) best = default;
            foreach (var s in atlas.Slots)
            {
                var path = s.Texture.DepotPath.GetResolvedText();
                if (string.IsNullOrEmpty(path)) continue;
                var f = Load(path);
                if (f?.RootChunk is CBitmapTexture bt && (int)(uint)bt.Width > best.w) best = (s, f, (int)(uint)bt.Width);
            }
            if (best.tex == null) { Console.WriteLine($"  ! no texture for {group.Key}"); continue; }
            using var img = RedImage.FromRedFile(best.tex);
            int W = (int)img.Metadata.Width, H = (int)img.Metadata.Height;
            var parts = best.slot.Parts.ToDictionary(p => Text(p.PartName), p => p, StringComparer.Ordinal);
            var count = 0;
            foreach (var icon in group)
            {
                if (!parts.TryGetValue(icon.Part, out var p)) { Console.WriteLine($"  ! part {icon.Part} missing in {group.Key}"); continue; }
                var c = p.ClippingRectInUVCoords;
                int x = (int)Math.Round(c.Left * W), w = (int)Math.Round((c.Right - c.Left) * W);
                int h = (int)Math.Round((c.Bottom - c.Top) * H);
                int y = H - (int)Math.Round(c.Top * H) - h; // the decoded texture is flipped vertically
                x = Math.Clamp(x, 0, W - 1); y = Math.Clamp(y, 0, H - 1);
                w = Math.Clamp(w, 1, W - x); h = Math.Clamp(h, 1, H - y);
                using var crop = img.Crop(x, y, w, h);
                crop.SaveToPNG(Path.Combine(pngDir, icon.FileBase + ".png"));
                written.Add(icon);
                count++;
            }
            Console.WriteLine($"  {group.Key}: {count} parts ({W}x{H})");
        }
        foreach (var a in archives) a.Dispose();
        return written;
    }

    internal static string TypeName(RedBaseClass r) => r.GetType().Name.Replace("gamedata", "").Replace("_Record", "");

    internal static string Text(IRedType v) => v switch
    {
        CName n => n.GetResolvedText() is { Length: > 0 } s && s != "None" ? s : null,
        CString s => string.IsNullOrEmpty((string)s) ? null : (string)s,
        TweakDBID t => t.GetResolvedText(),
        null => null,
        _ => v.ToString(),
    };

    internal static ulong Fnv1a64(string s)
    {
        ulong h = 0xCBF29CE484222325;
        foreach (var b in Encoding.UTF8.GetBytes(s)) { h ^= b; h *= 0x100000001B3; }
        return h;
    }
}

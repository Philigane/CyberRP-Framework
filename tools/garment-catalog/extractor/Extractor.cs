using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using WolvenKit.Common.Services;
using WolvenKit.RED4.Archive.Buffer;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.Types;
using RedArchive = WolvenKit.RED4.Archive.Archive;

namespace GarmentCatalog;

/// <summary>One mesh component of a garment appearance, as the client puppet copies it.</summary>
public record Part(string kind, string name, string resource, string variant, string mask, string bind);

public record Garment(string Id, string Area, string EntityName, string AppearanceName, string Quality);

public static class Extractor
{
    /// <summary>TweakDB equipment area → CyberRP wardrobe area. Other areas (underwear, none) are left out.</summary>
    static readonly Dictionary<string, string> Areas = new()
    {
        ["EquipmentArea.HeadArmor"] = "head",
        ["EquipmentArea.FaceArmor"] = "face",
        ["EquipmentArea.ChestArmor"] = "outer_chest",
        ["EquipmentArea.InnerChest"] = "inner_chest",
        ["EquipmentArea.LegArmor"] = "legs",
        ["EquipmentArea.Feet"] = "feet",
        ["EquipmentArea.Outfit"] = "outfit",
    };
    /// <summary>Admin catalog clothing category → wardrobe area (resources/cyberrp/shared/wardrobe-garments.ts).</summary>
    static readonly Dictionary<string, string> CategoryAreas = new()
    {
        ["headwear"] = "head",
        ["eyewear"] = "face",
        ["jackets"] = "outer_chest",
        ["shirts"] = "inner_chest",
        ["legwear"] = "legs",
        ["footwear"] = "feet",
        ["outfits"] = "outfit",
    };
    static readonly string[] AreaOrder = ["head", "face", "outer_chest", "inner_chest", "legs", "feet", "outfit"];

    /// <summary>Test and debug records: never offered.</summary>
    static readonly Regex TestRecord = new("(?i)test|debug|dummy|placeholder");

    static readonly List<RedArchive> archives = [];
    static readonly Dictionary<string, CR2WFile> files = new(StringComparer.Ordinal);

    public static int Run(Options opts)
    {
        Console.WriteLine($"Game: {opts.Game}\nWolvenKit: {opts.WolvenKit}\nRepo: {opts.Repo}");
        var hashes = new HashService();
        hashes.Load();
        Console.WriteLine("Loading TweakDB (about 2 minutes)...");
        new TweakDBService(hashes).LoadDB(Path.Combine(opts.Game, "r6", "cache", "tweakdb.bin")).Wait();

        var dropped = new SortedDictionary<string, string>(StringComparer.Ordinal);
        // The garment ids come from the admin catalog (tools/item-icons), the one list shared by the
        // admin panel, the inventory and the character creation; TweakDB gives their look and area.
        var adminFile = Path.Combine(opts.Repo, "resources", "cyberrp", "shared", "admin-catalog.json");
        var adminAreas = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var item in JsonDocument.Parse(File.ReadAllText(adminFile)).RootElement.GetProperty("items").EnumerateArray())
            if (CategoryAreas.TryGetValue(item.GetProperty("category").GetString(), out var a))
                adminAreas["Items." + item.GetProperty("id").GetString()] = a;
        Console.WriteLine($"Admin catalog garments: {adminAreas.Count}");
        var candidates = new List<Garment>();
        foreach (var id in TweakDBService.GetRecords())
        {
            var name = id.GetResolvedText();
            if (name == null || !adminAreas.ContainsKey(name)) continue;
            if (TweakDBService.GetRecord(id) is not gamedataClothing_Record c) { dropped[name] = "not a clothing record"; continue; }
            var equip = Text(c.EquipArea);
            var entity = Text(c.EntityName);
            var appearance = Text(c.AppearanceName);
            var tags = c.Tags?.Select(t => t.GetResolvedText()).ToHashSet() ?? [];
            string reason = null;
            if (equip == null || !Areas.ContainsKey(equip)) reason = "area " + (equip ?? "none");
            else if (TestRecord.IsMatch(name) || (entity != null && TestRecord.IsMatch(entity))) reason = "test or debug record";
            else if (tags.Contains("HideInUI")) reason = "HideInUI tag";
            else if (entity == null) reason = "no entity";
            else if (appearance == null) reason = "no appearance (template)";
            else if (Areas[equip] != adminAreas[name]) reason = "area " + Areas[equip] + " in TweakDB, " + adminAreas[name] + " in the admin catalog";
            if (reason != null) { dropped[name] = reason; continue; }
            candidates.Add(new Garment(name, Areas[equip], entity, appearance, Text(c.Quality)));
        }
        foreach (var missing in adminAreas.Keys.Where(k => !candidates.Any(c => c.Id == k) && !dropped.ContainsKey(k))) dropped[missing] = "not in TweakDB";
        Console.WriteLine($"Clothing candidates: {candidates.Count}, left out before the archives: {dropped.Count}");

        LoadArchives(opts.Game, hashes);
        var factory = LoadFactories();
        Console.WriteLine($"Factory entities: {factory.Count}");

        var recipes = new SortedDictionary<string, SortedDictionary<string, List<Part>>>(StringComparer.Ordinal);
        var kept = new List<Garment>();
        foreach (var g in candidates)
        {
            if (!factory.TryGetValue(g.EntityName, out var entPath)) { dropped[g.Id] = "entity not in the factories: " + g.EntityName; continue; }
            var recipe = new SortedDictionary<string, List<Part>>(StringComparer.Ordinal);
            string missing = null;
            foreach (var (sex, gender) in new[] { ("female", "Female"), ("male", "Male") })
            {
                var parts = Fitting(entPath, g.AppearanceName, gender, out var why);
                if (parts == null) { missing = sex + ": " + why; break; }
                recipe[sex] = parts;
            }
            if (missing != null) { dropped[g.Id] = missing; continue; }
            recipes[g.Id] = recipe;
            kept.Add(g);
        }

        // One record per look: quest, crafting and NPC loadout copies of a garment show the same thing.
        var looks = kept.GroupBy(g => g.EntityName + "|" + g.AppearanceName);
        var garments = new List<Garment>();
        var duplicates = new List<string>();
        foreach (var look in looks)
        {
            var ordered = look.OrderBy(Rank).ThenBy(g => g.Id.Length).ThenBy(g => g.Id, StringComparer.Ordinal).ToList();
            garments.Add(ordered[0]);
            foreach (var other in ordered.Skip(1))
            {
                dropped[other.Id] = "same look as " + ordered[0].Id;
                duplicates.Add(other.Id);
                recipes.Remove(other.Id);
            }
        }
        garments = garments.OrderBy(g => Array.IndexOf(AreaOrder, g.Area)).ThenBy(g => g.Id, StringComparer.Ordinal).ToList();

        var json = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

        // Recipes already in the file were checked in game: they are kept as they are (their chunk
        // masks can differ from the archives, see ../README.md). Only new garments get a generated one.
        var recipeFile = Path.Combine(opts.Repo, "resources", "cyberrp-appearance", "client", "src", "game", "puppet-outfits.json");
        var output = new SortedDictionary<string, JsonElement>(StringComparer.Ordinal);
        var preserved = 0;
        if (File.Exists(recipeFile))
            foreach (var kv in JsonDocument.Parse(File.ReadAllText(recipeFile)).RootElement.EnumerateObject())
                if (recipes.ContainsKey(kv.Name)) { output[kv.Name] = kv.Value.Clone(); preserved++; }
        foreach (var (id, recipe) in recipes)
            if (!output.ContainsKey(id)) output[id] = JsonSerializer.SerializeToElement(recipe, json);
        File.WriteAllText(recipeFile, JsonSerializer.Serialize(output, json) + "\n");
        Console.WriteLine($"Recipes kept from the previous file: {preserved}");

        var outDir = Path.Combine(opts.Repo, "tools", "garment-catalog", ".out");
        Directory.CreateDirectory(outDir);
        File.WriteAllLines(Path.Combine(outDir, "dropped.tsv"), dropped.Select(kv => kv.Key + "\t" + kv.Value));

        foreach (var area in AreaOrder) Console.WriteLine($"  {area}: {garments.Count(g => g.Area == area)}");
        Console.WriteLine($"Garments with a recipe, one per look: {garments.Count}");
        Console.WriteLine($"Recipes: {output.Count} (wrote {recipeFile})");
        foreach (var r in dropped.GroupBy(kv => kv.Value.StartsWith("same look as") ? "same look as another record" : Regex.Replace(kv.Value, ":.*", "")).OrderBy(g => g.Key))
            Console.WriteLine($"  left out, {r.Key}: {r.Count()}");
        foreach (var a in archives) a.Dispose();
        return 0;
    }

    /// <summary>Lower is preferred when several records share a look: the plain store item first.</summary>
    static int Rank(Garment g)
    {
        var name = g.Id["Items.".Length..];
        if (name.Contains("Crafting", StringComparison.OrdinalIgnoreCase)) return 3;
        if (Regex.IsMatch(name, "^(Weak|Normal|Hard|Story|Proficiency|Very_Hard|Rare|Epic|Legendary)_")) return 2;
        if (Regex.IsMatch(name, "^[A-Za-z]+_\\d+_[a-z]+_\\d+$")) return 0;
        return 1;
    }

    /// <summary>The TPP components of a garment for one body, or null with the reason.</summary>
    static List<Part> Fitting(string entPath, string appearance, string gender, out string why)
    {
        why = null;
        if (Load(entPath)?.RootChunk is not entEntityTemplate ent) { why = "entity file missing " + entPath; return null; }
        var wanted = appearance + "&" + gender + "&TPP";
        var entry = ent.Appearances.FirstOrDefault(a => a.Name.GetResolvedText() == wanted)
            ?? ent.Appearances
                .Where(a => a.Name.GetResolvedText() is string n && n.StartsWith(appearance + "&", StringComparison.Ordinal)
                    && n.Contains("&" + gender) && !n.Contains("&FPP"))
                .OrderBy(a => a.Name.GetResolvedText().Length).FirstOrDefault();
        if (entry == null) { why = "no " + wanted + " appearance"; return null; }
        var appPath = entry.AppearanceResource.DepotPath.GetResolvedText();
        if (appPath == null || Load(appPath)?.RootChunk is not appearanceAppearanceResource app) { why = "appearance file missing " + appPath; return null; }
        var appName = entry.AppearanceName.GetResolvedText();
        var def = app.Appearances.Select(h => h.Chunk).FirstOrDefault(d => d?.Name.GetResolvedText() == appName);
        if (def == null) { why = "no " + appName + " in " + appPath; return null; }
        if (def.CompiledData?.Data is not RedPackage pkg) { why = "no compiled data for " + appName; return null; }
        var parts = new List<Part>();
        foreach (var chunk in pkg.Chunks)
        {
            string kind = chunk.GetType() == typeof(entGarmentSkinnedMeshComponent) ? "garment"
                : chunk.GetType() == typeof(entSkinnedMeshComponent) ? "skinned"
                : chunk.GetType() == typeof(entMorphTargetSkinnedMeshComponent) ? "morph" : null;
            if (kind == null) continue;
            string resource, variant, bind = "root";
            ulong mask;
            bool enabled;
            if (chunk is entMorphTargetSkinnedMeshComponent morph)
            {
                resource = morph.MorphResource.DepotPath.GetResolvedText();
                variant = morph.MeshAppearance.GetResolvedText();
                mask = morph.ChunkMask;
                enabled = morph.IsEnabled;
                if (morph.Skinning?.Chunk is entSkinningBinding sb && sb.BindName.GetResolvedText() is { Length: > 0 } b) bind = b;
            }
            else
            {
                var mesh = (entSkinnedMeshComponent)chunk;
                resource = mesh.Mesh.DepotPath.GetResolvedText();
                variant = mesh.MeshAppearance.GetResolvedText();
                mask = mesh.ChunkMask;
                enabled = mesh.IsEnabled;
                if (mesh.Skinning?.Chunk is entSkinningBinding sb && sb.BindName.GetResolvedText() is { Length: > 0 } b) bind = b;
            }
            if (!enabled || string.IsNullOrEmpty(resource) || resource.Contains("shadow_meshes") || mask == 0) continue;
            if (!Exists(resource)) { why = "mesh missing " + resource; return null; }
            var name = ((entIComponent)chunk).Name.GetResolvedText();
            parts.Add(new Part(kind, name, resource, variant, mask.ToString(), bind));
        }
        if (parts.Count == 0) { why = "no mesh component in " + appName; return null; }
        return parts;
    }

    /// <summary>entity name → .ent path, from every item factory the game registers (test factories left out).</summary>
    static Dictionary<string, string> LoadFactories()
    {
        var result = new Dictionary<string, string>(StringComparer.Ordinal);
        if (Load(@"base\gameplay\factories.csv")?.RootChunk is not C2dArray index) throw new InvalidOperationException("factories.csv not found");
        foreach (var row in index.Data)
        {
            var path = row.Select(c => (string)c).FirstOrDefault(c => c != null && c.EndsWith(".csv", StringComparison.Ordinal));
            if (path == null || path.Contains(@"\test\")) continue;
            if (Load(path)?.RootChunk is not C2dArray csv) continue;
            foreach (var r in csv.Data)
                if (r.Count >= 2 && !result.ContainsKey(r[0])) result[r[0]] = r[1];
        }
        return result;
    }

    static void LoadArchives(string game, HashService hashes)
    {
        var pc = Path.Combine(game, "archive", "pc");
        foreach (var file in Directory.GetFiles(pc, "*.archive", SearchOption.AllDirectories).OrderBy(f => f, StringComparer.Ordinal))
        {
            var n = Path.GetFileName(file);
            if (n.StartsWith("lang_") || n.StartsWith("audio_") || file.Contains(Path.DirectorySeparatorChar + "mod" + Path.DirectorySeparatorChar)) continue;
            if (new ArchiveReader().ReadArchive(file, hashes, out var a) == EFileReadErrorCodes.NoError) archives.Add(a);
        }
        Console.WriteLine($"Archives: {archives.Count}");
    }

    static bool Exists(string depotPath)
    {
        var h = Fnv1a64(depotPath);
        return archives.Any(a => a.Files.ContainsKey(h));
    }

    static CR2WFile Load(string depotPath)
    {
        if (files.TryGetValue(depotPath, out var cached)) return cached;
        CR2WFile result = null;
        var h = Fnv1a64(depotPath);
        foreach (var a in archives)
        {
            if (!a.Files.ContainsKey(h)) continue;
            using var ms = new MemoryStream();
            a.CopyFileToStream(ms, h, false);
            ms.Position = 0;
            using var reader = new CR2WReader(ms);
            if (reader.ReadFile(out var f) == EFileReadErrorCodes.NoError) result = f;
            break;
        }
        files[depotPath] = result;
        return result;
    }

    static string Text(IRedType v) => v switch
    {
        CName n => n.GetResolvedText() is { Length: > 0 } s && s != "None" ? s : null,
        TweakDBID t => t.GetResolvedText() is { Length: > 0 } s && s != "None" ? s : null,
        null => null,
        _ => v.ToString(),
    };

    static ulong Fnv1a64(string s)
    {
        ulong h = 0xCBF29CE484222325;
        foreach (var b in Encoding.UTF8.GetBytes(s)) { h ^= b; h *= 0x100000001B3; }
        return h;
    }
}

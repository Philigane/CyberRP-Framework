using System.Globalization;
using System.Text.Json;
using WolvenKit.Common.Services;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.CR2W;
using WolvenKit.RED4.Types;
using RedArchive = WolvenKit.RED4.Archive.Archive;
using static ItemIconExtractor.Extractor;

namespace ItemIconExtractor;

// Deliberately fail closed on ambiguous appearances. Runtime captures are validation
// inputs only: never copy them into the generated result to conceal a resolution error.
internal sealed class HolsterDump : IDisposable
{
    internal record Mesh(string hash, string appearance, string mask);
    readonly List<RedArchive> archives = [];
    readonly Dictionary<ulong, RedArchive> files = [];
    readonly Dictionary<ulong, CR2WFile> resources = [];
    readonly Dictionary<string, HashSet<string>> factory = new(StringComparer.Ordinal);
    readonly List<string> trace = [];
    HashService hashes;
    Dictionary<string, Mesh[]> captures = new(StringComparer.Ordinal);
    readonly Dictionary<string, object[]> appearanceComparisons = new(StringComparer.Ordinal);
    static readonly HashSet<string> Categories = new(StringComparer.Ordinal)
        { "melee", "blades", "handguns", "smgs", "rifles", "shotguns", "snipers", "heavy" };
    static readonly JsonSerializerOptions Pretty = new() { WriteIndented = true };

    public static int Run(Options opts, HashService hashes)
    {
        using var tool = new HolsterDump();
        tool.Index(opts.Game, hashes);
        tool.captures = JsonSerializer.Deserialize<Dictionary<string, Mesh[]>>(File.ReadAllText(opts.Captures))
            ?? throw new InvalidDataException("Empty captures JSON");
        if (tool.captures.Count == 0) throw new InvalidDataException("No captures to validate");
        using var catalog = JsonDocument.Parse(File.ReadAllText(opts.Catalog));
        var wanted = catalog.RootElement.GetProperty("items").EnumerateArray()
            .Where(item => Categories.Contains(item.GetProperty("category").GetString()))
            .Select(item => item.GetProperty("id").GetString())
            .Select(id => id.StartsWith("Items.", StringComparison.Ordinal) ? id : "Items." + id)
            .Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToArray();
        var records = TweakDBService.GetRecords()
            .Where(id => id.GetResolvedText() is string name && wanted.Contains(name, StringComparer.Ordinal))
            .ToDictionary(id => id.GetResolvedText(), id => TweakDBService.GetRecord(id), StringComparer.Ordinal);
        var output = new SortedDictionary<string, Mesh[]>(StringComparer.Ordinal);
        var types = new SortedDictionary<string, string>(StringComparer.Ordinal);
        var unresolved = new SortedDictionary<string, string>(StringComparer.Ordinal);
        foreach (var name in wanted)
        {
            try
            {
                if (!records.TryGetValue(name, out var raw) || raw is not gamedataItem_Record item)
                    throw new InvalidDataException("TweakDB item record not found");
                output[name] = tool.Resolve(name, item);
                // The client cannot read TweakDB item types at runtime; unequipped weapons need them to prewarm.
                types[name] = Text(item.ItemType).Replace("ItemType.", "");
            }
            catch (Exception e) when (e is InvalidDataException || e is KeyNotFoundException)
            {
                unresolved[name] = e.Message;
                Console.WriteLine($"UNRESOLVED {name}: {e.Message}");
            }
        }
        Directory.CreateDirectory(opts.Out);
        var differences = new SortedDictionary<string, object>(StringComparer.Ordinal);
        var matches = 0;
        var resolvedMismatches = 0;
        var resolvedCount = output.Count;
        foreach (var (name, expected) in tool.captures.OrderBy(kv => kv.Key, StringComparer.Ordinal))
        {
            var resolved = output.TryGetValue(name, out var actual);
            actual ??= [];
            // Compare multisets: preserve repeated components, ignore component order only.
            var missing = Difference(expected, actual);
            var extra = Difference(actual, expected);
            if (resolved && missing.Length == 0 && extra.Length == 0)
            {
                matches++;
                Console.WriteLine($"MATCH {name} ({actual.Length} meshes)");
            }
            else
            {
                var cause = unresolved.GetValueOrDefault(name) ?? (resolved
                    ? "Resolved graph differs from runtime; excluded from candidate; publication blocked"
                    : "Capture record is not in the selected catalog");
                differences[name] = new { resolved, cause,
                    missing = missing.Select(tool.Describe).ToArray(),
                    extra = extra.Select(tool.Describe).ToArray() };
                if (resolved)
                {
                    resolvedMismatches++;
                    output.Remove(name);
                    unresolved[name] = cause;
                }
                tool.trace.Add($"VALIDATION {name}: resolved={resolved}; {cause}");
                foreach (var mesh in missing) tool.trace.Add($"  missing {JsonSerializer.Serialize(tool.Describe(mesh))}");
                foreach (var mesh in extra) tool.trace.Add($"  extra {JsonSerializer.Serialize(tool.Describe(mesh))}");
                Console.WriteLine($"{(resolved ? "MISMATCH" : "UNRESOLVED CAPTURE")} {name}: missing={missing.Length}, extra={extra.Length}; {cause}");
            }
        }
        // Keep the client format unchanged, including default appearance and all-bits mask.
        var json = "{\n" + string.Join(",\n", output.Select(kv =>
            "  " + JsonSerializer.Serialize(kv.Key) + ":" + JsonSerializer.Serialize(kv.Value))) + "\n}\n";
        var bytes = System.Text.Encoding.UTF8.GetByteCount(json);
        File.WriteAllText(Path.Combine(opts.Out, "holster-meshes.candidate.json"), json);
        File.WriteAllText(Path.Combine(opts.Out, "unresolved.json"), JsonSerializer.Serialize(unresolved, Pretty));
        File.WriteAllLines(Path.Combine(opts.Out, "resolution.txt"), tool.trace);
        File.WriteAllText(Path.Combine(opts.Out, "validation.json"), JsonSerializer.Serialize(new
            { matched = matches, total = tool.captures.Count, resolvedMismatches,
                publishableRecords = output.Count, jsonBytes = bytes, differences,
                appearanceComparisons = tool.appearanceComparisons }, Pretty));
        Console.WriteLine($"Resolved {resolvedCount}/{wanted.Length}; excluded {unresolved.Count}; candidate {output.Count}; captures {matches}/{tool.captures.Count}; JSON {bytes} bytes");
        if (resolvedMismatches != 0 || output.Count == 0)
        {
            Console.Error.WriteLine($"NOT PUBLISHED. Candidate and diagnostics: {opts.Out}");
            return 2;
        }
        File.WriteAllText(opts.HolsterOutput, json);
        var typesPath = Path.Combine(Path.GetDirectoryName(opts.HolsterOutput)!, "holster-types.json");
        var typesJson = "{\n" + string.Join(",\n", types.Where(kv => output.ContainsKey(kv.Key)).Select(kv =>
            "  " + JsonSerializer.Serialize(kv.Key) + ":" + JsonSerializer.Serialize(kv.Value))) + "\n}\n";
        File.WriteAllText(typesPath, typesJson);
        Console.WriteLine($"Published {typesPath}");
        Console.WriteLine($"Published {opts.HolsterOutput} ({bytes} bytes; {unresolved.Count} records left for runtime fallback)");
        return 0;
    }

    object Describe(Mesh mesh) => new { mesh.hash, path = Depot(ulong.Parse(mesh.hash, CultureInfo.InvariantCulture)), mesh.appearance, mesh.mask };

    string Depot(ulong hash) => hashes.Get(hash)
        ?? (files.TryGetValue(hash, out var archive) && archive.Files[hash].FileName is string name
            && !ulong.TryParse(name, out _) ? name : null);

    static Mesh[] Difference(IEnumerable<Mesh> left, IEnumerable<Mesh> right)
    {
        var remaining = right.ToList();
        return left.Where(mesh => !remaining.Remove(mesh)).ToArray();
    }

    void Index(string game, HashService hashes)
    {
        this.hashes = hashes;
        // Stock archives only. Expansion follows base; patch archives follow other
        // archives within each folder. Never load mods or write inside the install.
        foreach (var folder in new[] { "content", "ep1" })
        {
            var directory = Path.Combine(game, "archive", "pc", folder);
            if (!Directory.Exists(directory)) continue;
            foreach (var path in Directory.GetFiles(directory, "*.archive")
                .Where(p => !Path.GetFileName(p).StartsWith("lang_", StringComparison.OrdinalIgnoreCase)
                    && !Path.GetFileName(p).StartsWith("audio_", StringComparison.OrdinalIgnoreCase))
                .OrderBy(p => Path.GetFileName(p).StartsWith("patch", StringComparison.OrdinalIgnoreCase) ? 1 : 0)
                .ThenBy(p => p, StringComparer.Ordinal))
            {
                var status = new ArchiveReader().ReadArchive(path, hashes, out var archive);
                if (status != EFileReadErrorCodes.NoError) throw new InvalidDataException($"Archive {path}: {status}");
                archives.Add(archive);
                foreach (var hash in archive.Files.Keys) files[hash] = archive;
            }
        }
        // CSVs are cooked C2dArray resources, not textual comma-separated files.
        foreach (var (hash, archive) in files.OrderBy(kv => kv.Key))
        {
            var path = archive.Files[hash].FileName;
            if (!path.EndsWith(".csv", StringComparison.OrdinalIgnoreCase)) continue;
            if (Load(hash).RootChunk is not C2dArray csv) continue;
            var rows = csv.CompiledData.Count > 0 ? csv.CompiledData : csv.Data;
            foreach (var row in rows)
            {
                if (row.Count < 2) continue;
                var key = Text(row[0]);
                var depot = Text(row[1]);
                if (key == null || depot == null || !(depot.EndsWith(".ent", StringComparison.OrdinalIgnoreCase)
                    || depot.EndsWith(".app", StringComparison.OrdinalIgnoreCase))) continue;
                if (!factory.TryGetValue(key, out var paths)) factory[key] = paths = new(StringComparer.Ordinal);
                paths.Add(depot.Replace('/', '\\').ToLowerInvariant());
            }
            // Do not retain hundreds of unrelated CSV resources.
            resources.Remove(hash);
        }
        Console.WriteLine($"Archives: {archives.Count}; factory names: {factory.Count}");
    }

    CR2WFile Load(ulong hash)
    {
        if (resources.TryGetValue(hash, out var existing)) return existing;
        if (!files.TryGetValue(hash, out var archive)) throw new InvalidDataException($"Missing resource {hash} ({Depot(hash) ?? "unknown depot path"})");
        using var stream = new MemoryStream();
        archive.CopyFileToStream(stream, hash, false);
        stream.Position = 0;
        using var reader = new CR2WReader(stream);
        if (reader.ReadFile(out var file) != EFileReadErrorCodes.NoError)
            throw new InvalidDataException($"Cannot decode resource {hash}");
        resources[hash] = file;
        return file;
    }

    string Factory(string name, string extension, bool required = true)
    {
        if (name != null && name.EndsWith(extension, StringComparison.OrdinalIgnoreCase))
            return name.Replace('/', '\\').ToLowerInvariant();
        var paths = name != null && factory.TryGetValue(name, out var entries)
            ? entries.Where(p => p.EndsWith(extension, StringComparison.Ordinal)).ToArray() : [];
        if (paths.Length > 1) throw new InvalidDataException($"Ambiguous factory {name}: {string.Join(", ", paths)}");
        if (paths.Length == 1) return paths[0];
        if (required) throw new InvalidDataException($"Factory {name ?? "<empty>"} has no {extension}");
        return null;
    }

    sealed record Variant(ulong AppHash, string EntityName, string MappedName, appearanceAppearanceDefinition Definition);

    static string[] Tags(appearanceAppearanceDefinition definition) =>
        (definition.VisualTags?.Tags ?? []).Concat(definition.InheritedVisualTags?.Tags ?? [])
            .Select(t => Text(t)).Where(t => t != null).Distinct(StringComparer.Ordinal).ToArray();

    Variant[] Variants(ulong hash, string entityName = null, string mappedName = null)
    {
        if (Load(hash).RootChunk is not appearanceAppearanceResource app)
            throw new InvalidDataException($"Not an appearance resource: {hash} ({Depot(hash)})");
        return app.Appearances.Select(h => h.Chunk).Where(a => a != null)
            .Select(a => new Variant(hash, entityName, mappedName, a)).ToArray();
    }

    Variant SelectVariant(Variant[] variants, string requested, string[] tags, string fallback)
    {
        Variant Unique(Variant[] found, string rule)
        {
            // The game picks one tagged variant at random per item (seeded); colours differ, geometry
            // and placement do not. Use the first in resource order until the weapon is drawn once.
            if (found.Length > 1 && rule == "visual tags")
            {
                trace.Add($"  selection=visual tags (first of {found.Length}); appearance={Text(found[0].Definition.Name)}");
                return found[0];
            }
            if (found.Length > 1)
                throw new InvalidDataException($"Ambiguous {rule}: {string.Join(",", found.Select(v => $"{v.EntityName}/{Text(v.Definition.Name)}@{v.AppHash}"))}");
            if (found.Length == 0) return null;
            trace.Add($"  selection={rule}; appearance={Text(found[0].Definition.Name)}");
            return found[0];
        }
        // A literal default is a fallback, not an instruction to ignore visual tags.
        if (requested != null && requested != "default")
        {
            var exact = Unique(variants.Where(v => Text(v.Definition.Name) == requested).ToArray(), "explicit appearance");
            if (exact != null) return exact;
        }
        if (tags.Length > 0)
        {
            var tagged = Unique(variants.Where(v => tags.All(t => Tags(v.Definition).Contains(t, StringComparer.Ordinal))).ToArray(), "visual tags");
            if (tagged != null) return tagged;
            trace.Add($"  no appearance contains all requested tags [{string.Join(",", tags)}]; trying template default");
        }
        foreach (var name in new[] { fallback, "default" }.Where(n => n != null).Distinct(StringComparer.Ordinal))
        {
            var selected = Unique(variants.Where(v => (Text(v.Definition.Name) == name || v.EntityName == name && Text(v.Definition.Name) == v.MappedName)).ToArray(), $"fallback '{name}'");
            if (selected != null) return selected;
        }
        // A single definition cannot be confused with another variant.
        if (variants.Length == 1) return Unique(variants, "only appearance");
        throw new InvalidDataException($"No unambiguous appearance for '{requested ?? "<empty>"}', tags [{string.Join(",", tags)}], default '{fallback}'; available: {string.Join(",", variants.Select(v => Text(v.Definition.Name)))}");
    }

    Mesh[] Resolve(string record, gamedataItem_Record item)
    {
        var entityName = Text(item.EntityName);
        var appearanceName = Text(item.AppearanceName);
        var resourceName = Text(item.AppearanceResourceName);
        var tags = (item.VisualTags ?? []).Select(t => Text(t)).Where(t => t != null).Distinct(StringComparer.Ordinal).ToArray();
        trace.Add($"{record}: entityName={entityName}; appearanceName={appearanceName}; appearanceResourceName={resourceName}; tags={string.Join(",", tags)}");
        TraceParts(item);
        var depot = Factory(entityName, ".ent");
        if (Load(((ResourcePath)depot).GetRedHash()).RootChunk is not entEntityTemplate entity)
            throw new InvalidDataException($"Not an entity: {depot}");
        if (entity.Components == null)
            throw new InvalidDataException("Entity compiled components were not decoded by WolvenKit");
        var defaultName = Text(entity.DefaultAppearance);
        var schema = entity.VisualTagsSchema?.Chunk;
        trace.Add($"  ent={depot}; default={defaultName}; schema={Text(schema?.Schema)}; schema tags={string.Join(",", (schema?.VisualTags?.Tags ?? []).Select(t => Text(t)))}; ent components={entity.Components.Count}");
        var appPath = Factory(resourceName, ".app", false);
        Variant[] variants;
        string fallback = defaultName;
        if (appPath != null)
        {
            variants = Variants(((ResourcePath)appPath).GetRedHash());
        }
        else if (entity.Appearances.Count == 0)
        {
            // Some self-contained weapons (and vehicle weapons) have no .app at all.
            // Do not silently drop an explicitly requested external appearance resource.
            if (resourceName != null && resourceName != "default")
                throw new InvalidDataException($"Entity has no appearances and factory resource '{resourceName}' has no .app");
            trace.Add("  using entity components directly (empty appearance list)");
            return Collect(entity.Components);
        }
        else
        {
            var selector = resourceName != null && resourceName != "default" ? resourceName : appearanceName;
            var mappings = entity.Appearances.Where(a => Text(a.Name) == selector).ToArray();
            if (mappings.Length > 1) throw new InvalidDataException($"Ambiguous entity appearance '{selector}'");
            if (mappings.Length == 1)
            {
                var mapping = mappings[0];
                fallback = Text(mapping.AppearanceName) ?? defaultName;
                variants = Variants(mapping.AppearanceResource.DepotPath.GetRedHash(), Text(mapping.Name), fallback);
            }
            else
            {
                // entTemplateAppearance has no visualTags field. Its tags live on the
                // referenced .app definition; preserve the mapping while evaluating them.
                variants = entity.Appearances.SelectMany(mapping =>
                    Variants(mapping.AppearanceResource.DepotPath.GetRedHash(), Text(mapping.Name), Text(mapping.AppearanceName))
                        .Where(v => Text(v.Definition.Name) == v.MappedName)).ToArray();
                var defaultMapping = entity.Appearances.Where(a => Text(a.Name) == defaultName).ToArray();
                if (defaultMapping.Length == 1) fallback = Text(defaultMapping[0].AppearanceName) ?? defaultName;
            }
        }
        foreach (var v in variants)
            trace.Add($"  option app={v.AppHash} ({Depot(v.AppHash)}); entity appearance={v.EntityName}; name={Text(v.Definition.Name)}; visualTags={string.Join(",", Tags(v.Definition))}");
        // Diagnostic only: compare every definition to captures without using captures
        // to choose a definition or substitute a runtime mesh into generated output.
        CompareAppearances(record, variants, entity);
        var chosen = SelectVariant(variants, appearanceName, tags, fallback);
        trace.Add($"  app={chosen.AppHash} ({Depot(chosen.AppHash)}); appearance={Text(chosen.Definition.Name)}; app components={chosen.Definition.Components?.Count ?? 0}");
        return Collect(Components(chosen.Definition).Concat(entity.Components));
    }

    static IEnumerable<entIComponent> Components(appearanceAppearanceDefinition definition)
    {
        if (definition.Components == null)
            throw new InvalidDataException("Appearance compiled components were not decoded by WolvenKit");
        if (definition.Components.Count == 0 && (definition.PartsValues.Count > 0 || Text(definition.ParentAppearance) != null))
            throw new InvalidDataException("Appearance has an uncompiled part/inheritance graph");
        // Compiled components already include template parts and overrides. Walking
        // Includes/PartsValues again duplicates meshes; item slots are a separate graph.
        return definition.Components;
    }

    Mesh[] Collect(IEnumerable<entIComponent> components, bool log = true)
    {
        var result = new List<Mesh>();
        foreach (var c in components)
        {
            Mesh mesh = c switch
            {
                entMeshComponent m => ToMesh(m.Mesh.DepotPath, m.MeshAppearance, m.ChunkMask),
                entSkinnedMeshComponent m => ToMesh(m.Mesh.DepotPath, m.MeshAppearance, m.ChunkMask),
                _ => null,
            };
            if (mesh == null) continue;
            result.Add(mesh);
            if (log) trace.Add($"  component={Text(c.Name)}; {JsonSerializer.Serialize(Describe(mesh))}");
        }
        if (result.Count == 0) throw new InvalidDataException("Selected entity/appearance contains no nonzero meshes");
        return result.ToArray();
    }

    void CompareAppearances(string record, Variant[] variants, entEntityTemplate entity)
    {
        if (!captures.TryGetValue(record, out var expected)) return;
        var comparisons = new List<object>();
        foreach (var v in variants)
        {
            try
            {
                var meshes = Collect(Components(v.Definition).Concat(entity.Components), false);
                var missing = Difference(expected, meshes);
                var extra = Difference(meshes, expected);
                var exact = missing.Length == 0 && extra.Length == 0;
                comparisons.Add(new { appHash = v.AppHash.ToString(CultureInfo.InvariantCulture), path = Depot(v.AppHash),
                    entityAppearance = v.EntityName, appearance = Text(v.Definition.Name), tags = Tags(v.Definition), exact,
                    missing = missing.Select(Describe).ToArray(), extra = extra.Select(Describe).ToArray() });
                trace.Add($"  capture comparison {record}: {Depot(v.AppHash)}/{Text(v.Definition.Name)}; exact={exact}; missing={missing.Length}; extra={extra.Length}");
            }
            catch (InvalidDataException e)
            {
                comparisons.Add(new { appearance = Text(v.Definition.Name), error = e.Message });
            }
        }
        appearanceComparisons[record] = comparisons.ToArray();
    }

    void TraceParts(gamedataItem_Record item)
    {
        trace.Add($"  parts={string.Join(",", (item.Parts ?? []).Select(p => Text(p)))}; slotPartList={string.Join(",", (item.SlotPartList ?? []).Select(p => Text(p)))}");
        foreach (var id in item.SlotPartListPreset ?? [])
        {
            if (TweakDBService.GetRecord(id) is not gamedataSlotItemPartPreset_Record slot)
            {
                trace.Add($"  slotPartListPreset={Text(id)}: record unavailable");
                continue;
            }
            trace.Add($"  slotPartListPreset={Text(id)}; slot={Text(slot.Slot)}; itemPartPreset={Text(slot.ItemPartPreset)}; itemPartList={string.Join(",", (slot.ItemPartList ?? []).Select(p => Text(p)))}");
            // Log concrete child item metadata. Do not append every alternative in a
            // randomized list or duplicate parts already compiled into the weapon.
            if (Text(slot.ItemPartPreset) is { Length: > 0 } && TweakDBService.GetRecord(slot.ItemPartPreset) is gamedataItem_Record part)
                trace.Add($"    part entityName={Text(part.EntityName)}; appearanceResourceName={Text(part.AppearanceResourceName)}; appearanceName={Text(part.AppearanceName)}; tags={string.Join(",", (part.VisualTags ?? []).Select(t => Text(t)))}");
        }
    }

    static Mesh ToMesh(ResourcePath path, CName appearance, CUInt64 mask)
    {
        var hash = path.GetRedHash();
        // Use the RED4 hash directly, even when the depot path cannot be resolved.
        // WolvenKit constructors supply ulong.MaxValue for absent chunkMask fields.
        return hash == 0 ? null : new Mesh(hash.ToString(CultureInfo.InvariantCulture),
            appearance.GetResolvedText() ?? throw new InvalidDataException("Unresolved mesh appearance CName"),
            ((ulong)mask).ToString(CultureInfo.InvariantCulture));
    }

    public void Dispose()
    {
        foreach (var archive in archives) archive.Dispose();
    }
}

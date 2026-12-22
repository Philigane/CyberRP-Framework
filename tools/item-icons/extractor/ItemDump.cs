using System.Globalization;
using System.Text.Json;
using WolvenKit.Common.Services;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.CR2W;
using WolvenKit.RED4.Types;
using static ItemIconExtractor.Extractor;

namespace ItemIconExtractor;

internal static class ItemDump
{
    public static int Run(Options opts, HashService hashes)
    {
        var english = LoadLocalization(opts, hashes, "en", "en-us");
        var french = LoadLocalization(opts, hashes, "fr", "fr-fr");
        var items = new SortedDictionary<string, object>(StringComparer.Ordinal);
        foreach (var id in TweakDBService.GetRecords())
        {
            var name = id.GetResolvedText();
            if (name == null || !name.StartsWith("Items.", StringComparison.Ordinal)) continue;
            if (TweakDBService.GetRecord(id) is not gamedataItem_Record item) continue;

            var displayNameKey = item.DisplayName is gamedataLocKeyWrapper loc && loc.Key != 0 ? (object)loc.Key : DisplayNameKey(Text(item.DisplayName));
            string craftedItem = null;
            if (item is gamedataItemRecipe_Record recipe
                && TweakDBService.GetRecord(recipe.CraftingResult) is gamedataCraftingResult_Record result)
                craftedItem = Text(result.Item);

            items[name] = new
            {
                id = name,
                record = TypeName(item),
                itemType = Text(item.ItemType),
                itemCategory = Text(item.ItemCategory),
                equipArea = Text(item.EquipArea),
                quality = Text(item.Quality),
                tags = (item.Tags ?? []).Select(t => Text(t)).Where(t => t != null).ToArray(),
                visualTags = (item.VisualTags ?? []).Select(t => Text(t)).Where(t => t != null).ToArray(),
                entityName = Text(item.EntityName),
                appearanceName = Text(item.AppearanceName),
                appearanceResourceName = Text(item.AppearanceResourceName),
                iconPath = Text(item.IconPath),
                displayNameKey,
                name = english.Resolve(displayNameKey),
                nameFr = french.Resolve(displayNameKey),
                craftedItem,
            };
        }

        Directory.CreateDirectory(opts.Out);
        File.WriteAllText(Path.Combine(opts.Out, "items.json"),
            JsonSerializer.Serialize(items.Values.ToArray(), new JsonSerializerOptions { WriteIndented = true }));
        Console.WriteLine($"Wrote {items.Count} items to {Path.Combine(opts.Out, "items.json")}");
        return 0;
    }

    // Keep numeric keys numeric in JSON, and preserve named/LocKey keys as strings.
    static object DisplayNameKey(string raw)
    {
        if (string.IsNullOrEmpty(raw) || raw == "None") return null;
        if (ulong.TryParse(raw, NumberStyles.None, CultureInfo.InvariantCulture, out var number))
            return number == 0 ? null : (object)number;
        if (raw.StartsWith("LocKey#", StringComparison.Ordinal)
            && (raw.Length == 7 || raw == "LocKey#0")) return null;
        return raw;
    }

    internal sealed class Localization
    {
        public readonly Dictionary<ulong, string> Primary = new();
        public readonly Dictionary<string, string> Secondary = new(StringComparer.Ordinal);

        public string Resolve(object key)
        {
            if (key == null) return null;
            var raw = Convert.ToString(key, CultureInfo.InvariantCulture);
            var value = raw.StartsWith("LocKey#", StringComparison.Ordinal) ? raw.Substring(7) : raw;
            if (ulong.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out var number))
            {
                if (number == 0) return null;
                if (Primary.TryGetValue(number, out var primary)) return primary;
            }
            if (Secondary.TryGetValue(raw, out var secondary)) return secondary;
            return Secondary.GetValueOrDefault(value);
        }
    }

    internal static Localization LoadLocalization(Options opts, HashService hashes, string archiveLanguage, string locale)
    {
        var localization = new Localization();
        var loaded = 0;
        // Base first, expansion second; later entries override duplicate keys deterministically.
        foreach (var folder in new[] { "content", "ep1" })
        {
            var directory = Path.Combine(opts.Game, "archive", "pc", folder);
            if (!Directory.Exists(directory)) continue;
            foreach (var file in Directory.GetFiles(directory, "*.archive", SearchOption.TopDirectoryOnly)
                .OrderBy(f => f, StringComparer.Ordinal))
            {
                var filename = Path.GetFileNameWithoutExtension(file);
                if (!filename.StartsWith($"lang_{archiveLanguage}_text", StringComparison.OrdinalIgnoreCase)) continue;
                var status = new ArchiveReader().ReadArchive(file, hashes, out var archive);
                if (status != EFileReadErrorCodes.NoError)
                    throw new InvalidDataException($"Cannot read localization archive {file}: {status}");
                using (archive)
                {
                    foreach (var prefix in new[] { "base", "ep1" })
                    {
                        var depotPath = $@"{prefix}\localization\{locale}\onscreens\onscreens.json";
                        var hash = Fnv1a64(depotPath);
                        if (!archive.Files.ContainsKey(hash)) continue;
                        using var stream = new MemoryStream();
                        archive.CopyFileToStream(stream, hash, false);
                        stream.Position = 0;
                        using var reader = new CR2WReader(stream);
                        if (reader.ReadFile(out var resource) != EFileReadErrorCodes.NoError
                            || resource.RootChunk is not JsonResource json
                            || json.Root.Chunk is not localizationPersistenceOnScreenEntries entries)
                            throw new InvalidDataException($"Cannot read localization resource {depotPath} in {file}");

                        foreach (var entry in entries.Entries)
                        {
                            var text = Text(entry.FemaleVariant) ?? Text(entry.MaleVariant);
                            if (text == null) continue;
                            var primary = (ulong)entry.PrimaryKey;
                            if (primary != 0) localization.Primary[primary] = text;
                            var secondary = Text(entry.SecondaryKey);
                            if (secondary != null) localization.Secondary[secondary] = text;
                        }
                        loaded++;
                    }
                }
            }
        }
        Console.WriteLine($"Localization {locale}: {loaded} onscreens resources, {localization.Primary.Count} primary keys");
        return localization;
    }
}

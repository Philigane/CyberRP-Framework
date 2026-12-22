using System.Diagnostics;
using System.Text.Json;
using WolvenKit.Common.Services;
using WolvenKit.RED4.Types;
using static ItemIconExtractor.Extractor;

namespace ItemIconExtractor;

internal static class VehicleDump
{
    public static int Run(Options opts, HashService hashes)
    {
        var english = ItemDump.LoadLocalization(opts, hashes, "en", "en-us");
        var french = ItemDump.LoadLocalization(opts, hashes, "fr", "fr-fr");
        var vehicles = new SortedDictionary<string, Dictionary<string, object>>(StringComparer.Ordinal);
        var icons = new Dictionary<string, Icon>(StringComparer.Ordinal);
        foreach (var id in TweakDBService.GetRecords())
        {
            var name = id.GetResolvedText();
            if (name == null || !name.StartsWith("Vehicle.", StringComparison.Ordinal)
                || TweakDBService.GetRecord(id) is not gamedataVehicle_Record vehicle) continue;
            var key = vehicle.DisplayName?.Key;
            vehicles[name] = new()
            {
                ["id"] = name,
                ["type"] = TweakDBService.GetRecord(vehicle.Type) is gamedataVehicleType_Record type ? Text(type.EnumName) : Text(vehicle.Type),
                ["vehicleClass"] = Text(TweakDBService.GetFlat((TweakDBID)(name + ".vehicleClass"))),
                ["tags"] = (vehicle.Tags ?? []).Select(t => Text(t)).Where(t => t != null).ToArray(),
                ["affiliation"] = Text(vehicle.Affiliation),
                ["manufacturer"] = Text(vehicle.Manufacturer),
                ["model"] = Text(vehicle.Model),
                ["displayNameEn"] = english.Resolve(key),
                ["displayNameFr"] = french.Resolve(key),
                ["appearance"] = Text(vehicle.AppearanceName),
                ["entityTemplate"] = vehicle.EntityTemplatePath.DepotPath.GetResolvedText(),
            };
            // VehicleUIData contains specifications, while Icon references the UI atlas record.
            if (TweakDBService.GetRecord(vehicle.Icon) is gamedataUIIcon_Record ui
                && ui.AtlasResourcePath.DepotPath.GetResolvedText() is { Length: > 0 } atlas
                && !atlas.EndsWith("atlas_inventory_fallback.inkatlas", StringComparison.Ordinal)
                && Text(ui.AtlasPartName) is { Length: > 0 } part)
                icons[name] = new Icon(atlas, part);
        }

        Directory.CreateDirectory(opts.Out);
        var pngOut = Path.Combine(opts.Out, "vehicle-textures");
        var written = ExtractPngs(opts with { Out = pngOut }, hashes, icons.Values.Distinct().ToList());
        var mapPath = Path.Combine(opts.Out, "vehicle-icon-map.json");
        var map = icons.Where(kv => written.Contains(kv.Value)).ToDictionary(
            kv => kv.Key.Substring(8), kv => Path.Combine(pngOut, "png", kv.Value.FileBase + ".png"));
        File.WriteAllText(mapPath, JsonSerializer.Serialize(map));
        var start = new ProcessStartInfo("node") { UseShellExecute = false };
        start.ArgumentList.Add(Path.Combine(Options.FindToolDir(), "build-vehicle-icons.mjs"));
        start.ArgumentList.Add(mapPath);
        using var process = Process.Start(start);
        process.WaitForExit();
        if (process.ExitCode != 0) return process.ExitCode;
        foreach (var id in map.Keys) vehicles["Vehicle." + id]["icon"] = "vehicle-icons/" + id + ".webp";
        File.WriteAllText(Path.Combine(opts.Out, "vehicles.json"), JsonSerializer.Serialize(vehicles.Values,
            new JsonSerializerOptions { WriteIndented = true }));
        Console.WriteLine($"Wrote {vehicles.Count} Vehicle.* records and {map.Count} icons");
        return 0;
    }
}

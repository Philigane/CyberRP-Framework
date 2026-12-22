using System.Numerics;
using System.Text;
using System.Text.Json;
using SharpGLTF.Validation;
using WolvenKit.Common.Conversion;
using WolvenKit.Common.DDS;
using WolvenKit.Common.Services;
using WolvenKit.Modkit.RED4.Tools;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.CR2W;
using WolvenKit.RED4.CR2W.JSON;
using RedArchive = WolvenKit.RED4.Archive.Archive;

namespace HoloMapExtractor;

/// <summary>
/// Writes to the work folder:
/// - layers.json and one .glb per layer (WolvenKit glTF axes, mesh-local) with the world transform of
///   its component in 3dmap_view.ent (game axes);
/// - cubes/&lt;district&gt;.rgba16 (base mip, R16G16B16A16_UNORM texels) and cubes/&lt;district&gt;.json;
/// - triggers.json: the district outlines in world space, game x/y.
/// </summary>
public static class Extractor
{
    const string MapDir = @"base\entities\cameras\3dmap\";
    const string ViewEntity = MapDir + "3dmap_view.ent";
    const string CubeMesh = MapDir + "3dmap_triangle_soup.mesh";
    static readonly string[] Layers = ["terrain", "roads", "roads_borders", "metro", "cliffs", "water"];
    // Trigger areas that are not districts: editing copies, the NCX area inside Morro Rock, a Dogtown duplicate.
    static readonly string[] SkippedTriggers = ["ncx_trigger", "worldmap_sub_trigger"];
    const double FixedPoint = 131072.0; // WorldPosition FixedPoint Bits per metre

    static readonly JsonSerializerOptions Indented = new() { WriteIndented = true };
    static readonly List<RedArchive> Archives = [];

    public static int Run(Options opts)
    {
        Console.WriteLine($"Game: {opts.Game}\nWolvenKit: {opts.WolvenKit}\nOut: {opts.Out}");
        var hashes = new HashService();
        hashes.Load();
        foreach (var file in Directory.GetFiles(Path.Combine(opts.Game, "archive", "pc"), "*.archive", SearchOption.AllDirectories).Order(StringComparer.OrdinalIgnoreCase))
        {
            var n = Path.GetFileName(file);
            if (n.StartsWith("lang_") || n.StartsWith("audio_") || file.Contains(Path.DirectorySeparatorChar + "mod" + Path.DirectorySeparatorChar)) continue;
            if (new ArchiveReader().ReadArchive(file, hashes, out var a) == EFileReadErrorCodes.NoError) Archives.Add(a);
        }
        Console.WriteLine($"Archives: {Archives.Count}");
        Directory.CreateDirectory(opts.Out);

        using var view = JsonDocument.Parse(ToJson(Load(ViewEntity)));
        var chunks = view.RootElement.GetProperty("Data").GetProperty("RootChunk").GetProperty("compiledData").GetProperty("Data").GetProperty("Chunks")
            .EnumerateArray().ToArray();
        var byName = new Dictionary<string, JsonElement>();
        foreach (var c in chunks) if (Name(c) is string n) byName.TryAdd(n, c);

        ExportLayers(opts, chunks, byName);
        ExportCubes(opts, chunks, byName);
        ExportTriggers(opts, chunks, byName);
        foreach (var a in Archives) a.Dispose();
        return 0;
    }

    static void ExportLayers(Options opts, JsonElement[] chunks, Dictionary<string, JsonElement> byName)
    {
        var layers = new Dictionary<string, object>();
        foreach (var layer in Layers)
        {
            var mesh = MapDir + "3dmap_" + layer + ".mesh";
            // Several components may draw the same mesh (see-through copies); they share one transform.
            var component = chunks.First(c => MeshPath(c) == mesh);
            var (position, rotation) = World(component, byName);
            var target = Path.Combine(opts.Out, layer);
            if (File.Exists(target + ".glb")) File.Delete(target + ".glb");
            // WolvenKit appends .glb; default LOD filter keeps LOD 0 only.
            if (!MeshTools.ExportMeshWithoutRig(Load(mesh), new FileInfo(target), lodFilter: true, isGLBinary: true, vMode: ValidationMode.TryFix) || !File.Exists(target + ".glb"))
                throw new InvalidOperationException("Mesh export failed: " + mesh);
            layers[layer] = new { file = layer + ".glb", component = Name(component), position = Vec(position), quaternion = new[] { rotation.X, rotation.Y, rotation.Z, rotation.W } };
            Console.WriteLine($"Layer {layer}: {new FileInfo(target + ".glb").Length / 1024} KB, position {position}, quaternion {rotation}");
        }
        File.WriteAllText(Path.Combine(opts.Out, "layers.json"), JsonSerializer.Serialize(layers, Indented));
    }

    static void ExportCubes(Options opts, JsonElement[] chunks, Dictionary<string, JsonElement> byName)
    {
        var dir = Path.Combine(opts.Out, "cubes");
        if (Directory.Exists(dir)) Directory.Delete(dir, true);
        Directory.CreateDirectory(dir);
        using var soup = JsonDocument.Parse(ToJson(Load(CubeMesh)));
        var materials = soup.RootElement.GetProperty("Data").GetProperty("RootChunk").GetProperty("localMaterialBuffer").GetProperty("materials");
        foreach (var material in materials.EnumerateArray())
        {
            var p = new Dictionary<string, JsonElement>();
            foreach (var value in material.GetProperty("values").EnumerateArray())
                foreach (var prop in value.EnumerateObject())
                    if (prop.Name != "$type") p[prop.Name] = prop.Value;
            if (!p.TryGetValue("WorldPosTex", out var tex)) continue;
            var texture = tex.GetProperty("DepotPath").GetProperty("$value").GetString();
            var district = Path.GetFileName(texture).Replace("_data.xbm", "");
            var component = chunks.FirstOrDefault(c => MeshPath(c) == CubeMesh && (Name(c) ?? "").StartsWith(district + "_data"));
            // nw4 and sw1 have no TransMin and no component in 3dmap_view.ent: the game does not draw them.
            if (!p.ContainsKey("TransMin") || component.ValueKind == JsonValueKind.Undefined)
            {
                Console.WriteLine($"Cubes {district}: skipped (no TransMin or no component)");
                continue;
            }
            var (position, rotation) = World(component, byName);
            if (!rotation.IsIdentity) throw new InvalidDataException($"Cubes {district}: rotated component {Name(component)} is not supported");

            using var image = RedImage.FromRedFile(Load(texture));
            var width = (int)image.Metadata.Width;
            var height = (int)image.Metadata.Height;
            if (image.Metadata.Format != DXGI_FORMAT.DXGI_FORMAT_R16G16B16A16_UNORM)
                throw new InvalidDataException($"{texture}: {image.Metadata.Format}, expected R16G16B16A16_UNORM");
            var dds = image.SaveToDDSMemory();
            var offset = BitConverter.ToUInt32(dds, 84) == 0x30315844 ? 148 : 128; // "DX10" header extension
            var bytes = width * height * 8;
            File.WriteAllBytes(Path.Combine(dir, district + ".rgba16"), dds[offset..(offset + bytes)]);
            var meta = new
            {
                texture,
                component = Name(component),
                width,
                height,
                TransMin = Vector(p["TransMin"]),
                TransMax = Vector(p["TransMax"]),
                CubeSize = p["CubeSize"].GetDouble(),
                position = Vec(position),
            };
            File.WriteAllText(Path.Combine(dir, district + ".json"), JsonSerializer.Serialize(meta, Indented));
            Console.WriteLine($"Cubes {district}: {width}x{height}, component {Name(component)} at {position}");
        }
    }

    static void ExportTriggers(Options opts, JsonElement[] chunks, Dictionary<string, JsonElement> byName)
    {
        var triggers = new List<object>();
        foreach (var c in chunks)
        {
            if (c.GetProperty("$type").GetString() != "gameStaticTriggerAreaComponent") continue;
            var name = Name(c);
            if (name == null || !name.EndsWith("_trigger") || SkippedTriggers.Contains(name)) continue; // *_trigger_backup too
            var points = c.GetProperty("outline").GetProperty("Data").GetProperty("points").EnumerateArray()
                .Select(pt => ToWorld(c, byName, new Vector3(pt.GetProperty("X").GetSingle(), pt.GetProperty("Y").GetSingle(), pt.GetProperty("Z").GetSingle())))
                .Select(w => new[] { w.X, w.Y })
                .ToArray();
            triggers.Add(new { id = name[..^"_trigger".Length], points });
        }
        File.WriteAllText(Path.Combine(opts.Out, "triggers.json"), JsonSerializer.Serialize(triggers, Indented));
        Console.WriteLine($"Triggers: {triggers.Count}");
    }

    // World transform of a component: its localTransform, then each parent's along parentTransform.bindName.
    static (Vector3 Position, Quaternion Rotation) World(JsonElement component, Dictionary<string, JsonElement> byName)
    {
        var position = Vector3.Zero;
        var rotation = Quaternion.Identity;
        for (var c = component; c.ValueKind != JsonValueKind.Undefined; c = Parent(c, byName))
        {
            var (t, q) = Local(c);
            position = Vector3.Transform(position, q) + t;
            rotation = Quaternion.Concatenate(rotation, q);
        }
        return (position, rotation);
    }

    static Vector3 ToWorld(JsonElement component, Dictionary<string, JsonElement> byName, Vector3 point)
    {
        var (position, rotation) = World(component, byName);
        return Vector3.Transform(point, rotation) + position;
    }

    static (Vector3, Quaternion) Local(JsonElement c)
    {
        if (!c.TryGetProperty("localTransform", out var t)) return (Vector3.Zero, Quaternion.Identity);
        var p = t.GetProperty("Position");
        float Axis(string a) => (float)(p.GetProperty(a).GetProperty("Bits").GetDouble() / FixedPoint);
        var o = t.GetProperty("Orientation");
        return (new Vector3(Axis("x"), Axis("y"), Axis("z")),
            new Quaternion(o.GetProperty("i").GetSingle(), o.GetProperty("j").GetSingle(), o.GetProperty("k").GetSingle(), o.GetProperty("r").GetSingle()));
    }

    static JsonElement Parent(JsonElement c, Dictionary<string, JsonElement> byName)
    {
        if (!c.TryGetProperty("parentTransform", out var pt) || pt.ValueKind != JsonValueKind.Object || !pt.TryGetProperty("Data", out var d) || d.ValueKind != JsonValueKind.Object) return default;
        var bind = d.GetProperty("bindName").GetProperty("$value").GetString();
        return bind != null && byName.TryGetValue(bind, out var parent) ? parent : default;
    }

    static string Name(JsonElement c) =>
        c.TryGetProperty("name", out var n) && n.ValueKind == JsonValueKind.Object && n.TryGetProperty("$value", out var v) ? v.GetString() : null;

    static string MeshPath(JsonElement c) =>
        c.TryGetProperty("mesh", out var m) && m.ValueKind == JsonValueKind.Object && m.TryGetProperty("DepotPath", out var d) ? d.GetProperty("$value").GetString() : null;

    static double[] Vector(JsonElement v) => [v.GetProperty("X").GetDouble(), v.GetProperty("Y").GetDouble(), v.GetProperty("Z").GetDouble()];
    static float[] Vec(Vector3 v) => [v.X, v.Y, v.Z];

    static string ToJson(CR2WFile file) => RedJsonSerializer.Serialize(new RedFileDto(file, false));

    static CR2WFile Load(string depotPath)
    {
        var h = Fnv1a64(depotPath);
        foreach (var a in Archives)
        {
            if (!a.Files.ContainsKey(h)) continue;
            using var ms = new MemoryStream();
            a.CopyFileToStream(ms, h, false);
            ms.Position = 0;
            using var reader = new CR2WReader(ms);
            if (reader.ReadFile(out var f) == EFileReadErrorCodes.NoError && f != null) return f;
            throw new InvalidDataException("CR2W read failed: " + depotPath);
        }
        throw new FileNotFoundException("Not in the game archives: " + depotPath);
    }

    static ulong Fnv1a64(string s)
    {
        ulong h = 0xCBF29CE484222325;
        foreach (var b in Encoding.UTF8.GetBytes(s)) { h ^= b; h *= 0x100000001B3; }
        return h;
    }
}

using System.Security.Cryptography;
using WolvenKit.Common.Services;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.CR2W;
using WolvenKit.RED4.Types;
using RedArchive = WolvenKit.RED4.Archive.Archive;
namespace ItemIconExtractor;
internal static class EyeGlowBuild
{
    const string Source = @"base\fx\characters\common\eyes\eye_glow_blue";
    const string Depot = @"cyberrp\fx\eyes\eye_glow_";
    static readonly (string Name, byte R, byte G, byte B)[] Palette = [
        ("red",255,0,0), ("orange",255,200,40), ("gold",255,170,20), ("yellow",255,255,0),
        ("green",0,255,30), ("aqua",0,255,150), ("cyan",0,255,255), ("blue",0,110,255),
        ("purple",130,30,255), ("pink",255,140,255), ("magenta",255,0,255), ("white",255,255,255)];
    // Brighter base so the runtime intensity (alpha, clamped to 0..1) can go above vanilla.
    const float Boost = 3f;

    static CR2WFile Read(Stream stream)
    {
        using var reader = new CR2WReader(stream);
        reader.ParsingError += e => e is InvalidDefaultValueEventArgs;
        if (reader.ReadFile(out var file) != EFileReadErrorCodes.NoError) throw new InvalidDataException("CR2W read failed");
        return file;
    }
    static CR2WFile Read(byte[] data) => Read(new MemoryStream(data));
    static byte[] Write(CR2WFile file)
    {
        using var stream = new MemoryStream();
        using (var writer = new CR2WWriter(stream, System.Text.Encoding.UTF8, true)) writer.WriteFile(file);
        return stream.ToArray();
    }
    static effectTrackItemParticles Track(CR2WFile f) => ((worldEffect)f.RootChunk).Events.Select(h => h.Chunk).OfType<effectTrackItemParticles>().Single();
    static CMaterialInstance Material(CParticleEmitter e) => (CMaterialInstance)e.LocalMaterialInstance.Chunk;
    static CColor Color(CMaterialInstance m) => (CColor)m.Values.Single(v => v.Key == (CName)"Color").Value;
    static void Check(bool condition, string message) { if (!condition) throw new InvalidDataException(message); }

    public static int Run(string game, string output)
    {
        Directory.CreateDirectory(output);
        // A fresh staging folder prevents stale files from entering the archive on repeat runs.
        var staging = Path.Combine(output, "source-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(staging);
        var hashes = new HashService(); hashes.Load();
        var source = new Dictionary<string, byte[]>();
        foreach (var path in Directory.GetFiles(Path.Combine(game, "archive", "pc", "content"), "*.archive").OrderBy(p => p, StringComparer.Ordinal))
        {
            if (Path.GetFileName(path).StartsWith("lang_") || Path.GetFileName(path).StartsWith("audio_")) continue;
            if (new ArchiveReader().ReadArchive(path, hashes, out var archive) != EFileReadErrorCodes.NoError) throw new InvalidDataException(path);
            foreach (var entry in archive.Files.Values.Where(f => f.FileName == Source + ".effect" || f.FileName == Source + ".particle"))
            {
                using var stream = new MemoryStream(); archive.CopyFileToStream(stream, entry.Key, false);
                source[entry.FileName] = stream.ToArray();
                Console.WriteLine($"SOURCE {entry.FileName} from {path} SHA256={Convert.ToHexString(SHA256.HashData(stream.ToArray()))}");
            }
        }
        Check(source.Count == 2, "Missing vanilla sources");
        var expected = new Dictionary<string, byte[]>();
        void Save(string depot, CR2WFile file)
        {
            var bytes = Write(file); Read(bytes); // Validate every loose binary before packing.
            var path = Path.Combine(staging, depot); Directory.CreateDirectory(Path.GetDirectoryName(path)); File.WriteAllBytes(path, bytes);
            expected.Add(depot, bytes);
        }
        foreach (var (name, r, g, b) in Palette)
        {
            var effect = Read(source[Source + ".effect"]);
            var particle = Read(source[Source + ".particle"]);
            var track = Track(effect);
            track.ParticleSystem = new CResourceReference<CParticleSystem>(Depot + name + ".particle");
            track.Alpha.InputParameterOverride = "intensity";
            track.Alpha.InputParameterIsPostMultiplier = true;
            ((worldEffect)effect.RootChunk).InputParameterNames.Add("intensity");
            var emitters = ((CParticleSystem)particle.RootChunk).Emitters;
            Check(emitters.Count == 4, "Unexpected emitter count");
            for (var i = 0; i < emitters.Count; i++)
            {
                var emitter = emitters[i].Chunk;
                var material = Material(emitter);
                var color = Color(material); color.Red = r; color.Green = g; color.Blue = b;
                var mult = material.Values.Single(v => v.Key == (CName)"ColorMultiplier");
                mult.Value = (CFloat)((float)(CFloat)mult.Value * Boost);
                // Preserve local material semantics and all cooked particle blobs. Also give
                // each emitter its own external material fallback, with identical values.
                var miPath = Depot + name + "_" + i + ".mi";
                emitter.Material = new CResourceReference<IMaterial>(miPath);
                Save(miPath, new CR2WFile { RootChunk = material });
            }
            Save(Depot + name + ".particle", particle);
            Save(Depot + name + ".effect", effect);
            // Undo only the intended changes on reparsed outputs and compare canonical
            // CR2W bytes: catches accidental edits to curves, cooked buffers or timing.
            var originalEffect = Read(source[Source + ".effect"]);
            var checkEffect = Read(expected[Depot + name + ".effect"]);
            Track(checkEffect).ParticleSystem = Track(originalEffect).ParticleSystem;
            Track(checkEffect).Alpha = Track(originalEffect).Alpha;
            ((worldEffect)checkEffect.RootChunk).InputParameterNames = ((worldEffect)originalEffect.RootChunk).InputParameterNames;
            Check(Write(checkEffect).SequenceEqual(Write(originalEffect)), "Unexpected effect changes");
            var originalParticle = Read(source[Source + ".particle"]);
            var checkParticle = Read(expected[Depot + name + ".particle"]);
            for (var i = 0; i < 4; i++)
            {
                var original = ((CParticleSystem)originalParticle.RootChunk).Emitters[i].Chunk;
                var check = ((CParticleSystem)checkParticle.RootChunk).Emitters[i].Chunk;
                check.Material = original.Material;
                var color = Color(Material(check)); var originalColor = Color(Material(original));
                color.Red = originalColor.Red; color.Green = originalColor.Green; color.Blue = originalColor.Blue;
                Material(check).Values.Single(v => v.Key == (CName)"ColorMultiplier").Value = Material(original).Values.Single(v => v.Key == (CName)"ColorMultiplier").Value;
            }
            Check(Write(checkParticle).SequenceEqual(Write(originalParticle)), "Unexpected particle changes");
        }
        var archivePath = Path.Combine(output, "cyberrp_eyeglow.archive");
        using (var stream = File.Create(archivePath))
            Check(new ArchiveWriter(hashes, new WolvenKit.SerilogWrapper()).WriteArchive(new DirectoryInfo(staging), stream), "Pack failed");
        Check(new ArchiveReader().ReadArchive(archivePath, hashes, out var packed) == EFileReadErrorCodes.NoError, "Archive read failed");
        Check(packed.Files.Count == expected.Count, "Wrong packed file count");
        foreach (var entry in packed.Files.Values)
        {
            Check(expected.ContainsKey(entry.FileName), "Unexpected depot path: " + entry.FileName);
            using var stream = new MemoryStream(); packed.CopyFileToStream(stream, entry.Key, false);
            var bytes = stream.ToArray();
            Check(bytes.SequenceEqual(expected[entry.FileName]), "Packed bytes differ: " + entry.FileName);
            var file = Read(bytes);
            var stem = System.Text.RegularExpressions.Regex.Replace(Path.GetFileNameWithoutExtension(entry.FileName), @"^eye_glow_(.+?)(_\d)?$", "$1"); var palette = Palette.Single(p => p.Name == stem);
            void CheckColor(CMaterialInstance m) { var c = Color(m); Check(c.Red == palette.R && c.Green == palette.G && c.Blue == palette.B && c.Alpha == 255, "Wrong colour"); }
            if (file.RootChunk is worldEffect effect)
            {
                var track = Track(file);
                Check(track.ParticleSystem.DepotPath.GetResolvedText() == Depot + palette.Name + ".particle", "Wrong particle reference");
                Check(track.Alpha.InputParameterOverride == (CName)"intensity" && track.Alpha.InputParameterIsPostMultiplier && effect.InputParameterNames.Contains("intensity"), "Intensity wiring missing");
                Check(effect.EffectLoops.Count == 1, "Loop missing");
            }
            else if (file.RootChunk is CParticleSystem particle)
            {
                Check(particle.Emitters.Count == 4, "Lost emitter");
                for (var i = 0; i < 4; i++) { var e = particle.Emitters[i].Chunk; CheckColor(Material(e)); Check(expected.ContainsKey(e.Material.DepotPath.GetResolvedText()), "Material missing"); Check(e.RenderResourceBlob.Chunk != null, "Lost cooked blob"); }
            }
            else if (file.RootChunk is CMaterialInstance material) CheckColor(material);
            else throw new InvalidDataException("Unexpected root");
            Console.WriteLine("VERIFIED " + entry.FileName);
        }
        Console.WriteLine($"PASS {expected.Count} packed CR2W files; {new FileInfo(archivePath).Length} bytes; SHA256={Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(archivePath)))}; staging={staging}");
        return 0;
    }
}



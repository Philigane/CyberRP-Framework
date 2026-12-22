using System.IO.Compression;
using System.Security.Cryptography;
using WolvenKit.Common.Model.Arguments;
using WolvenKit.Common.Services;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.CR2W;
using WolvenKit.RED4.Types;
namespace ItemIconExtractor;
/// <summary>
/// F11 voice range: a red ring projected top-down as a decal, one effect per radius bucket.
/// Source: the q104 AV crash-site warning zone (a 20 x 20 m red emissive ground decal).
/// </summary>
internal static class VoiceRangeBuild
{
    const string SourceEffect = @"base\fx\quest\q104\av_crashsite\q104_av_warning_zone.effect";
    const string SourceMaterial = @"base\fx\quest\q104\av_crashsite\q104_av_warning_zone.mi";
    const string Template = @"base\materials\decal_emissive_color.mt";
    const string Depot = @"cyberrp\fx\voice\";
    const string MaterialPath = Depot + "voice_range.mi";
    const string TexturePath = Depot + "voice_range_ring.xbm";
    public static readonly int[] Buckets = [3, 5, 10, 15, 20, 25, 30, 40];
    // Timing: full size at once, hold ~1.2 s, faded out at 3 s. No loop.
    const float Length = 3f, FadeIn = 0.15f, FadeOut = 1.8f;
    // As the stock q104 zone. In game, 60 hid the whole decal; 1 paints ground, slopes and props.
    const float NormalThreshold = 1f;
    const float MinHeight = 6f;
    const byte R = 255, G = 40, B = 40;
    const float EmissiveEV = 4.5f;
    // Texture: 1024 px = 2r. Ring about 3% of the radius thick, its outer edge just inside the box.
    const int Size = 1024;
    const double RingCenter = 0.975, RingHalf = 0.015, Soft = 0.006;
    const byte FillAlpha = 38; // ~15%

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
    static void Check(bool condition, string message) { if (!condition) throw new InvalidDataException(message); }
    static List<effectTrackItemDecal> Decals(worldEffect e) => e.Events.Select(h => h.Chunk).OfType<effectTrackItemDecal>().ToList();
    public static float Height(int r) => Math.Max(r, MinHeight);

    /// <summary>Alpha of the ring texture at a normalised distance from the centre (1 = box edge).</summary>
    public static byte RingAlpha(double d)
    {
        static double Smooth(double e0, double e1, double x) { var t = Math.Clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
        var ring = 1 - Smooth(RingHalf - Soft, RingHalf + Soft, Math.Abs(d - RingCenter));
        var fill = 1 - Smooth(RingCenter - RingHalf - Soft, RingCenter - RingHalf + Soft, d);
        var a = Math.Max(ring * 255, fill * FillAlpha);
        return (byte)Math.Round(Math.Clamp(a, 0, 255));
    }

    // White RGB (the colour comes from the material) and the ring mask in alpha, like the source texture.
    static byte[] RingPng()
    {
        var raw = new byte[Size * (Size * 4 + 1)];
        for (var y = 0; y < Size; y++)
        {
            var row = y * (Size * 4 + 1);
            raw[row] = 0;
            for (var x = 0; x < Size; x++)
            {
                double dx = (x + 0.5) / Size * 2 - 1, dy = (y + 0.5) / Size * 2 - 1;
                var i = row + 1 + x * 4;
                raw[i] = raw[i + 1] = raw[i + 2] = 255;
                raw[i + 3] = RingAlpha(Math.Sqrt(dx * dx + dy * dy));
            }
        }
        using var png = new MemoryStream();
        png.Write([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
        void Chunk(string type, byte[] data)
        {
            var len = new byte[4]; System.Buffers.Binary.BinaryPrimitives.WriteUInt32BigEndian(len, (uint)data.Length); png.Write(len);
            var body = System.Text.Encoding.ASCII.GetBytes(type).Concat(data).ToArray(); png.Write(body);
            var crc = new byte[4]; System.Buffers.Binary.BinaryPrimitives.WriteUInt32BigEndian(crc, Crc32(body)); png.Write(crc);
        }
        var ihdr = new byte[13];
        System.Buffers.Binary.BinaryPrimitives.WriteUInt32BigEndian(ihdr, Size);
        System.Buffers.Binary.BinaryPrimitives.WriteUInt32BigEndian(ihdr.AsSpan(4), Size);
        ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
        Chunk("IHDR", ihdr);
        using (var z = new MemoryStream())
        {
            using (var zs = new ZLibStream(z, CompressionLevel.Optimal, true)) zs.Write(raw);
            Chunk("IDAT", z.ToArray());
        }
        Chunk("IEND", []);
        return png.ToArray();
    }
    static uint Crc32(byte[] data)
    {
        var crc = 0xFFFFFFFFu;
        foreach (var b in data) { crc ^= b; for (var k = 0; k < 8; k++) crc = (crc & 1) != 0 ? (crc >> 1) ^ 0xEDB88320u : crc >> 1; }
        return ~crc;
    }

    // Top mip of a texture as RGBA8 bytes, through an uncompressed DDS.
    static byte[] Pixels(CBitmapTexture texture)
    {
        using var image = RedImage.FromXBM(texture);
        image.Convert(WolvenKit.Common.DDS.DXGI_FORMAT.DXGI_FORMAT_R8G8B8A8_UNORM);
        var dds = image.SaveToDDSMemory();
        var header = dds[84] == (byte)'D' && dds[85] == (byte)'X' && dds[86] == (byte)'1' && dds[87] == (byte)'0' ? 148 : 128;
        return dds.AsSpan(header, Size * Size * 4).ToArray();
    }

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
            foreach (var entry in archive.Files.Values.Where(f => f.FileName == SourceEffect || f.FileName == SourceMaterial))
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

        // Texture: PNG generated here (kept next to the archive for review), imported as a BC7 xbm with mips.
        var pngPath = Path.Combine(output, "voice_range_ring.png");
        File.WriteAllBytes(pngPath, RingPng());
        using (var image = RedImage.LoadFromPNGFile(pngPath))
        {
            var texture = image.SaveToXBM(new XbmImportArgs
            {
                TextureGroup = Enums.GpuWrapApieTextureGroup.TEXG_Generic_Color,
                RawFormat = Enums.ETextureRawFormat.TRF_TrueColor,
                Compression = Enums.ETextureCompression.TCM_QualityColor,
                GenerateMipMaps = true,
                IsStreamable = true,
                IsGamma = false,
            }, false);
            Save(TexturePath, new CR2WFile { RootChunk = texture });
        }

        // Material: the q104 instance of decal_emissive_color, with our texture and colour.
        var materialFile = Read(source[SourceMaterial]);
        var material = (CMaterialInstance)materialFile.RootChunk;
        Check(material.BaseMaterial.DepotPath.GetResolvedText() == Template, "Unexpected source template");
        materialFile.EmbeddedFiles.Clear();
        CKeyValuePair Value(string key) => material.Values.Single(v => v.Key == (CName)key);
        Value("Emissive").Value = new CResourceReference<ITexture>(TexturePath);
        var color = (CColor)Value("EmissiveColor").Value; color.Red = R; color.Green = G; color.Blue = B; color.Alpha = 255;
        Value("EmissiveEV").Value = (CFloat)EmissiveEV;
        Value("AlphaMaskContrast").Value = (CFloat)0f; // keep the faint fill linear
        Save(MaterialPath, materialFile);

        foreach (var r in Buckets)
        {
            var file = Read(source[SourceEffect]);
            var effect = (worldEffect)file.RootChunk;
            var tracks = effect.TrackRoot.Chunk.Tracks;
            Check(tracks.Count == 3 && Decals(effect).Count == 1 && effect.EffectLoops.Count == 1, "Unexpected source effect layout");
            // Drop the loop: the effect plays once.
            var loops = tracks.Where(t => t.Chunk is effectTrack tr && tr.Items.Any(i => i.Chunk is effectTrackItemLoopMarker)).ToList();
            Check(loops.Count == 1, "Loop track missing");
            tracks.Remove(loops[0]);
            var markers = effect.Events.Where(h => h.Chunk is effectTrackItemLoopMarker).ToList();
            foreach (var m in markers) effect.Events.Remove(m);
            effect.EffectLoops.Clear();
            effect.Length = Length;

            var decal = Decals(effect).Single();
            decal.Material = new CResourceReference<IMaterial>(MaterialPath);
            decal.Scale = new CEvaluatorVectorConst
            {
                Value = new Vector4 { X = 2 * r, Y = 2 * r, Z = Height(r), W = 1 },
                FreeAxes = Enums.EFreeVectorAxes.FVA_Three,
                Spill = true,
            };
            decal.NormalThreshold = NormalThreshold;
            decal.FadeInTime = FadeIn;
            decal.FadeOutTime = FadeOut;
            decal.TimeBegin = 0f;
            decal.TimeDuration = Length;
            decal.IsAttached = false;
            decal.DecalRenderMode = Enums.EDecalRenderMode.DRM_AllStatic;
            decal.SurfaceType = Enums.ERenderObjectType.ROT_Static;
            // Second track: vehicles are dynamic and only reached by object type.
            var vehicle = (effectTrackItemDecal)decal.DeepCopy();
            vehicle.DecalRenderMode = Enums.EDecalRenderMode.DRM_ObjectType;
            vehicle.SurfaceType = Enums.ERenderObjectType.ROT_Vehicle;
            vehicle.Ruid = (CRUID)Extractor.Fnv1a64($"cyberrp voice range vehicle decal {r}");
            tracks.Add(new CHandle<effectTrackBase>(new effectTrack { Items = [new CHandle<effectTrackItem>(vehicle)] }));
            effect.Events.Add(new CHandle<effectTrackItem>(vehicle));
            Save(EffectPath(r), file);
        }

        var archivePath = Path.Combine(output, "cyberrp_voicerange.archive");
        using (var stream = File.Create(archivePath))
            Check(new ArchiveWriter(hashes, new WolvenKit.SerilogWrapper()).WriteArchive(new DirectoryInfo(staging), stream), "Pack failed");
        Check(new ArchiveReader().ReadArchive(archivePath, hashes, out var packed) == EFileReadErrorCodes.NoError, "Archive read failed");
        Check(packed.Files.Count == expected.Count, "Wrong packed file count");
        var original = (worldEffect)Read(source[SourceEffect]).RootChunk;
        var originalParticle = original.Events.Select(h => h.Chunk).OfType<effectTrackItemParticles>().Single();
        foreach (var entry in packed.Files.Values)
        {
            Check(expected.ContainsKey(entry.FileName), "Unexpected depot path: " + entry.FileName);
            using var stream = new MemoryStream(); packed.CopyFileToStream(stream, entry.Key, false);
            var bytes = stream.ToArray();
            Check(bytes.SequenceEqual(expected[entry.FileName]), "Packed bytes differ: " + entry.FileName);
            var file = Read(bytes);
            if (file.RootChunk is worldEffect effect)
            {
                var r = Buckets.Single(b => EffectPath(b) == entry.FileName);
                Check(Math.Abs(effect.Length - Length) < 1e-4 && effect.EffectLoops.Count == 0, "Effect must play once for 3 s");
                Check(!effect.Events.Any(h => h.Chunk is effectTrackItemLoopMarker), "Loop marker left");
                var items = effect.TrackRoot.Chunk.Tracks.SelectMany(t => ((effectTrack)t.Chunk).Items).Select(i => i.Chunk).ToList();
                Check(items.Count == effect.Events.Count && items.Count == 3, "Tracks and events differ");
                var particle = effect.Events.Select(h => h.Chunk).OfType<effectTrackItemParticles>().Single();
                Check(particle.ParticleSystem.DepotPath.GetResolvedText() == originalParticle.ParticleSystem.DepotPath.GetResolvedText()
                    && file.EmbeddedFiles.Count == 1, "Lost the decal streaming particle");
                var decals = Decals(effect);
                Check(decals.Count == 2, "Expected two decal tracks");
                Check(decals.Any(d => d.DecalRenderMode == Enums.EDecalRenderMode.DRM_AllStatic)
                    && decals.Any(d => d.DecalRenderMode == Enums.EDecalRenderMode.DRM_ObjectType && d.SurfaceType == Enums.ERenderObjectType.ROT_Vehicle), "Surface coverage missing");
                Check(decals.Select(d => (ulong)d.Ruid).Distinct().Count() == 2, "Duplicate RUID");
                foreach (var d in decals)
                {
                    var s = ((CEvaluatorVectorConst)d.Scale.Chunk).Value;
                    Check(s.X == 2 * r && s.Y == 2 * r && s.Z == Height(r), "Wrong decal box for " + r);
                    Check(d.Material.DepotPath.GetResolvedText() == MaterialPath, "Wrong material");
                    Check(d.TimeBegin == 0 && Math.Abs(d.TimeDuration - Length) < 1e-4 && d.FadeInTime == FadeIn && d.FadeOutTime == FadeOut, "Wrong timing");
                    Check(d.NormalThreshold == NormalThreshold && !d.IsAttached, "Wrong culling or attachment");
                }
            }
            else if (file.RootChunk is CMaterialInstance m)
            {
                Check(m.BaseMaterial.DepotPath.GetResolvedText() == Template && file.EmbeddedFiles.Count == 0, "Wrong material base");
                var tex = (IRedResourceReference)m.Values.Single(v => v.Key == (CName)"Emissive").Value;
                Check(tex.DepotPath.GetResolvedText() == TexturePath && tex.Flags != InternalEnums.EImportFlags.Embedded, "Wrong texture reference");
                var c = (CColor)m.Values.Single(v => v.Key == (CName)"EmissiveColor").Value;
                Check(c.Red == R && c.Green == G && c.Blue == B, "Wrong colour");
            }
            else if (file.RootChunk is CBitmapTexture t)
            {
                Check(t.Width == Size && t.Height == Size, "Wrong texture size");
                var px = Pixels(t);
                byte A(double d) { var x = (int)Math.Round((d + 1) / 2 * Size - 0.5); var y = Size / 2; return px[(y * Size + Math.Clamp(x, 0, Size - 1)) * 4 + 3]; }
                Check(Math.Abs(A(0) - FillAlpha) <= 4 && Math.Abs(A(0.5) - FillAlpha) <= 4, $"Fill alpha {A(0)}");
                Check(A(RingCenter) >= 230, $"Ring alpha {A(RingCenter)}");
                Check(A(0.9995) <= 8 && px[3] == 0, $"Edge alpha {A(0.9995)}");
                Check(px[(Size / 2 * Size + Size / 2) * 4] >= 250, "Texture RGB must be white");
            }
            else throw new InvalidDataException("Unexpected root");
            Console.WriteLine("VERIFIED " + entry.FileName);
        }
        Console.WriteLine($"PASS {expected.Count} packed CR2W files; {new FileInfo(archivePath).Length} bytes; SHA256={Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(archivePath)))}; staging={staging}");
        return 0;
    }

    static string EffectPath(int r) => Depot + "voice_range_" + r + ".effect";
}

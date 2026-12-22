using System.Security.Cryptography;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.CR2W;
using WolvenKit.RED4.Types;
using WolvenKit.Common.Services;

namespace ItemIconExtractor;

internal static class UpperBodyBuild
{
    const string GraphPath = @"base\gameplay\anim_graphs\player_base.animgraph";
    const string CarrierPath = @"base\animations\player\male\body\player_locomotion_sick.anims";
    const string RigPath = @"base\characters\entities\player\player_man_skeleton.rig";
    const string PillSet = @"base\animations\quest\side_quests\sq031\sq031_01a_smack_afterlife\sq031_01a_smack_afterlife__player_male.anims";
    const string DrinkSet = @"base\animations\quest\main_quests\part1\q108\q108_11_thompson\anim\player_johnny\q108_11_thompson__player_johnny.anims";
    const string OutfitSet = @"base\animations\quest\main_quests\epilogue\q204\q204_08_farewell\body\q204_08_farewell__player_male.anims";
    const string Outfit = "player__stand__lh_necklace_rh_on_drawer__01";
    const string Pill = "stand__rh_pill__01__take_pill__01";
    const string Drink = "player_johnny__stand__2h_on_sides__01__drink_bottle__01";

    static byte[] Append(animAnimSet target, byte[] bytes, string name)
    {
        var source = (animAnimSet)Read(bytes).RootChunk;
        if (source.Rig.DepotPath.GetResolvedText() != RigPath)
            throw new InvalidDataException($"Unexpected rig for {name}: {source.Rig.DepotPath.GetResolvedText()}");
        var entry = source.Animations.Single(h => h.Chunk.Animation.Chunk.Name == name);
        var animation = entry.Chunk.Animation.Chunk;
        var buffer = animation.AnimBuffer.Chunk;
        var address = buffer switch
        {
            animAnimationBufferSimd simd => simd.DataAddress,
            animAnimationBufferCompressed compressed => compressed.DataAddress,
            _ => throw new InvalidDataException($"Unknown animation buffer for {name}")
        };
        // Fallback indices are local to the source set. Keep the original payload intact.
        if (buffer is animAnimationBufferSimd s) s.FallbackFrameIndices.Clear();
        var chunk = source.AnimationDataChunks[(int)(uint)address.UnkIndex];
        address.UnkIndex = (uint)target.AnimationDataChunks.Count;
        target.AnimationDataChunks.Add(chunk);
        target.Animations.Add(entry);
        Console.WriteLine($"{name} {animation.Duration}s {source.Rig.DepotPath.GetResolvedText()}");
        return chunk.Buffer.Buffer.GetBytes();
    }

    static CR2WFile Read(byte[] data)
    {
        using var reader = new CR2WReader(new MemoryStream(data));
        reader.ParsingError += e => e is InvalidDefaultValueEventArgs;
        if (reader.ReadFile(out var file) != EFileReadErrorCodes.NoError)
            throw new InvalidDataException("CR2W read failed");
        return file;
    }

    static animAnimNode_Base Of(animPoseLink link) => link?.Node?.Chunk;
    static byte[] Write(CR2WFile f)
    {
        using var m = new MemoryStream();
        using (var w = new CR2WWriter(m, System.Text.Encoding.UTF8, true))
            w.WriteFile(f);
        return m.ToArray();
    }

    static animPoseLink Pose(animAnimNode_Base n) => new()
    {
        Node = new CWeakHandle<animAnimNode_Base>(n)
    };
    static animFloatLink Float(animAnimNode_FloatValue n) => new()
    {
        Node = new CWeakHandle<animAnimNode_FloatValue>(n)
    };
    public static int Run(string game, string itpArchive, string curves, string output)
    {
        System.Globalization.CultureInfo.CurrentCulture = System.Globalization.CultureInfo.InvariantCulture;
        var hashes = new HashService();
        hashes.Load();
        var files = new Dictionary<string, byte[]>();
        foreach (var path in Directory.EnumerateFiles(Path.Combine(game, "archive", "pc", "content"), "*.archive"))
        {
            if (Path.GetFileName(path).StartsWith("lang_"))
                continue;
            if (new ArchiveReader().ReadArchive(path, hashes, out var archive) != EFileReadErrorCodes.NoError)
                continue;
            foreach (var entry in archive.Files.Values.Where(x => x.FileName is CarrierPath or RigPath or PillSet or DrinkSet or OutfitSet))
            {
                using var stream = new MemoryStream();
                archive.CopyFileToStream(stream, entry.Key, false);
                files.TryAdd(entry.FileName, stream.ToArray());
            }

            if (files.Count == 5)
                break;
        }

        var carrier = Read(files[CarrierPath]);
        var set = (animAnimSet)carrier.RootChunk;
        if (set.Rig.DepotPath.GetResolvedText() != RigPath)
            throw new InvalidDataException("Unexpected carrier rig " + set.Rig.DepotPath.GetResolvedText());
        var originals = set.Animations.Select(h => h.Chunk.Animation.Chunk.Name.GetResolvedText()).ToArray();
        var saw = new SmokeWalkBake((animRig)Read(files[RigPath]).RootChunk, curves, set);
        var foodChunk = Append(set, files[PillSet], Pill);
        var drinkChunk = Append(set, files[DrinkSet], Drink);
        var outfitChunk = Append(set, files[OutfitSet], Outfit);
        var setBytes = Write(carrier);
        Console.WriteLine($"Carrier {RigPath}: {originals.Length} original animations + 4 baked clips + 3 native clips");
        if (new ArchiveReader().ReadArchive(itpArchive, hashes, out var itp) != EFileReadErrorCodes.NoError)
            throw new Exception("itp archive");
        var ge = itp.Files.Values.Single(e => e.FileName == GraphPath);
        using var gm = new MemoryStream();
        itp.CopyFileToStream(gm, ge.Key, false);
        var gfile = Read(gm.ToArray());
        var g = (animAnimGraph)gfile.RootChunk;
        var root = (animAnimNode_Root)g.RootNode.Chunk;
        var outputNode = root.Nodes.Select(h => h.Chunk).OfType<animAnimNode_Output>().Single();
        // skip ITP's body-proportion TranslateBone chain so its offsets still apply on top of the clip
        animAnimNode_Base lastItp = null;
        var node = Of(outputNode.Node);
        int itpCount = 0;
        animPoseLink InputOf(animAnimNode_Base n) => n switch
        {
            animAnimNode_TranslateBone t => t.InputNode,
            animAnimNode_RotateBone r => r.InputNode,
            _ => null
        };
        while (InputOf(node) != null && (node.DebugName.GetResolvedText() ?? "").StartsWith("itp_"))
        {
            lastItp = node;
            node = Of(InputOf(node));
            itpCount++;
        }

        var basePose = node;
        Console.WriteLine("ITP body nodes=" + itpCount + " insert above " + basePose.GetType().Name);
        var template = root.Nodes.Select(h => h.Chunk).Concat(g.NodesToInit.Select(h => h.Chunk))
            .OfType<animAnimNode_BlendOverride>()
            .FirstOrDefault(b => b.BlendMethod?.Chunk is animPoseBlendMethod_Mask m && m.MaskName == "_base_upperbody");
        if (lastItp == null)
            throw new InvalidDataException("ITP body chain missing");
        animAnimNode_BlendOverride AddLayer(animAnimNode_Base input, string feature, string[] masks, float blendTime, string[] clipNames)
        {
            var weight = new animAnimNode_FloatInput
            {
                Group = feature,
                Name = "direction",
                Id = uint.MaxValue
            }; // AnimFeature_Bump.direction = layer weight 0..1
            var index = new animAnimNode_FloatInput
            {
                Group = feature,
                Name = "source",
                Id = uint.MaxValue
            }; // AnimFeature_Bump.source = clip index A/B
            // Each play switches banks to activate a fresh animation node.
            var clips = clipNames.Concat(clipNames).Select(n => new animAnimNode_SkAnim
            {
                Animation = n, ApplyMotion = false, IsLooped = n == "saw_hold",
                Resume = false, CollectEvents = false, Id = uint.MaxValue
            }).ToArray();
            var sw = new animAnimNode_Switch
            {
                BlendTime = blendTime,
                NumInputs = (uint)clips.Length,
                WeightNode = Float(index),
                Id = uint.MaxValue
            };
            foreach (var c in clips)
                sw.InputNodes.Add(Pose(c));
            animAnimNode_BlendOverride Override(animAnimNode_Base below, string mask) => new()
            {
                InputNode = Pose(below),
                OverrideInputNode = Pose(sw),
                WeightNode = Float(weight),
                BlendAllTracks = true,
                BlendTrackMode = Enums.animEBlendTracksMode.AGBT_Interpolate,
                BlendMethod = new CHandle<animIPoseBlendMethod>(new animPoseBlendMethod_Mask { MaskName = mask }),
                DebugName = feature,
                Id = uint.MaxValue
            };
            // Both arms sample the same A/B switch and weight, with no second playback clock.
            var added = new animAnimNode_Base[] { weight, index }.Concat(clips).Append(sw).ToList();
            foreach (var mask in masks)
            {
                var blend = Override(input, mask);
                if (template != null) blend.TimeWarpingEnabled = template.TimeWarpingEnabled;
                blend.GetDeltaMotionFromOverride = false;
                added.Add(blend);
                input = blend;
            }
            foreach (var n in added)
            {
                root.Nodes.Add(new CHandle<animAnimNode_Base>(n));
                g.NodesToInit.Add(new CHandle<animAnimNode_Base>(n));
            }

            g.AnimFeatures.Add(new animAnimFeatureEntry { Name = feature, ClassName = "animAnimFeature_Bump" });
            return (animAnimNode_BlendOverride)input;
        }

        string[] smoke = ["saw_lighting", "saw_hold", "saw_puff", "saw_throw"];
        string[] meals = [Pill, Drink];
        var arm = AddLayer(basePose, "cyberrp_upper", ["TPP_r_arm_LS"], 0.3f, smoke);
        var body = AddLayer(arm, "cyberrp_body", ["_base_upperbody"], 0, meals);
        var blend = AddLayer(body, "cyberrp_arms", ["TPP_r_arm_LS", "TPP_l_arm_LS"], 0, [Outfit]);
        if (lastItp is animAnimNode_TranslateBone lt)
            lt.InputNode = Pose(blend);
        else if (lastItp is animAnimNode_RotateBone lr)
            lr.InputNode = Pose(blend);
        else
            outputNode.Node = Pose(blend);
        var graphBytes = Write(gfile);
        // verify by re-reading
        var reGraph = (animAnimGraph)Read(graphBytes).RootChunk;
        var reSet = (animAnimSet)Read(setBytes).RootChunk;
        var names = reSet.Animations.Select(h => h.Chunk.Animation.Chunk.Name.GetResolvedText()).ToList();
        var cursor = Of(((animAnimNode_Root)reGraph.RootNode.Chunk).Nodes.Select(h => h.Chunk)
            .OfType<animAnimNode_Output>().Single().Node);
        for (int i = 0; i < itpCount; i++) cursor = Of(InputOf(cursor));
        animAnimNode_Switch CheckLayer(string feature, string mask, float time, string[] namesAB)
        {
            if (cursor is not animAnimNode_BlendOverride layer || layer.DebugName != feature ||
                layer.BlendMethod.Chunk is not animPoseBlendMethod_Mask method || method.MaskName != mask ||
                Of(layer.OverrideInputNode) is not animAnimNode_Switch sw || (float)sw.BlendTime != time ||
                sw.InputNodes.Count != namesAB.Length * 2)
                throw new InvalidDataException("Invalid layer " + feature);
            for (int i = 0; i < sw.InputNodes.Count; i++)
            {
                var clip = (animAnimNode_SkAnim)Of(sw.InputNodes[i]);
                string expected = namesAB[i % namesAB.Length];
                if (clip.Animation != expected || (bool)clip.IsLooped != (expected == "saw_hold") || clip.ApplyMotion)
                    throw new InvalidDataException("Invalid switch input " + i);
            }
            cursor = Of(layer.InputNode);
            return sw;
        }
        var left = CheckLayer("cyberrp_arms", "TPP_l_arm_LS", 0, [Outfit]);
        var right = CheckLayer("cyberrp_arms", "TPP_r_arm_LS", 0, [Outfit]);
        if (!ReferenceEquals(left, right)) throw new InvalidDataException("Arm switches diverged");
        CheckLayer("cyberrp_body", "_base_upperbody", 0, meals);
        CheckLayer("cyberrp_upper", "TPP_r_arm_LS", 0.3f, smoke);
        saw.Verify(reSet);
        if (!names.SequenceEqual(originals.Concat(smoke).Concat(meals).Append(Outfit)) ||
            !reSet.AnimationDataChunks[^3].Buffer.Buffer.GetBytes().SequenceEqual(foodChunk) ||
            !reSet.AnimationDataChunks[^2].Buffer.Buffer.GetBytes().SequenceEqual(drinkChunk) ||
            !reSet.AnimationDataChunks[^1].Buffer.Buffer.GetBytes().SequenceEqual(outfitChunk))
            throw new InvalidDataException("Carrier animation data changed");
        Directory.CreateDirectory(Path.GetDirectoryName(output));
        var staging = Directory.CreateTempSubdirectory("upperbody-").FullName;
        var outArchive = staging + ".archive";
        try
        {
            foreach (var (p, b) in new[]
            {
                (GraphPath, graphBytes),
                (CarrierPath, setBytes)
            })
            {
                var o = Path.Combine(staging, p);
                Directory.CreateDirectory(Path.GetDirectoryName(o));
                File.WriteAllBytes(o, b);
            }

            using (var f = File.Create(outArchive))
                if (!new ArchiveWriter(hashes, new WolvenKit.SerilogWrapper()).WriteArchive(new DirectoryInfo(staging), f))
                    throw new Exception("pack failed");
            if (new ArchiveReader().ReadArchive(outArchive, hashes, out var packed) != EFileReadErrorCodes.NoError || packed.Files.Count != 2)
                throw new Exception("packed read failed");
            foreach (var e in packed.Files.Values)
            {
                using var copy = new MemoryStream();
                packed.CopyFileToStream(copy, e.Key, false);
                if (!copy.ToArray().SequenceEqual(e.FileName == CarrierPath ? setBytes : graphBytes))
                    throw new Exception("packed data mismatch");
                Console.WriteLine("PACKED " + e.FileName);
            }

            File.Copy(outArchive, output, true);
            Console.WriteLine("PASS SHA256=" + Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(output))));
            return 0;
        }
        finally
        {
            Directory.Delete(staging, true);
            File.Delete(outArchive);
        }
    }
}

using WolvenKit.RED4.Types;
using System.Text.Json;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;
using J = System.Text.Json.JsonElement;

namespace ItemIconExtractor;

internal sealed class SmokeWalkBake
{
    readonly animRig rig;
    readonly string[] names;
    readonly int[] parent, fingers;
    readonly V[] offset, rest;
    readonly Q[] local, basis;
    readonly int arm, elbow, hand, prop;
    readonly V camera;
    readonly Dictionary<string, List<(float time, V target, Q wrist)>> samples = new();
    static Q ReadQ(Quaternion q) => Q.Normalize(new(q.I, q.J, q.K, q.R));
    static Q Rot(J q) => Q.Normalize(new(q[0].GetSingle(), q[1].GetSingle(), q[2].GetSingle(), q[3].GetSingle()));
    static V Pos(J p) => new(p[0].GetSingle(), p[1].GetSingle(), p[2].GetSingle());
    static Vector3 Red(V v) => new()
    {
        X = v.X,
        Y = v.Y,
        Z = v.Z
    };
    static animKeyRotation Key(int i, float t, Q q) => new()
    {
        Idx = (ushort)i,
        Time = t,
        Rotation = new()
        {
            I = q.X,
            J = q.Y,
            K = q.Z,
            R = q.W
        }
    };
    int Id(string name) => Array.IndexOf(names, name) is int i && i >= 0 ? i : throw new Exception(name);
    void FK(V[] ls, Q[] q, V[] p, Q[] r)
    {
        for (int i = 0; i < names.Length; i++)
        {
            int j = parent[i];
            p[i] = j < 0 ? ls[i] : p[j] + V.Transform(ls[i], r[j]);
            r[i] = j < 0 ? q[i] : Q.Normalize(r[j] * q[i]);
        }
    }

    static Q Swing(V a, V b)
    {
        a = V.Normalize(a);
        b = V.Normalize(b);
        return Q.Normalize(new Q(V.Cross(a, b), 1 + V.Dot(a, b)));
    }

    public SmokeWalkBake(animRig skeleton, string curves, animAnimSet set)
    {
        rig = skeleton;
        names = rig.BoneNames.Select(n => n.GetResolvedText()).ToArray();
        parent = rig.BoneParentIndexes.Select(x => (int)x).ToArray();
        offset = rig.BoneTransforms.Select(t => new V(t.Translation.X, t.Translation.Y, t.Translation.Z)).ToArray();
        local = rig.BoneTransforms.Select(t => ReadQ(t.Rotation)).ToArray();
        rest = new V[names.Length];
        basis = new Q[names.Length];
        FK(offset, local, rest, basis);
        // Horizontal camera at eye level. Model axes are +X right, +Y forward and +Z up.
        camera = (rest[Id("LeftEye")] + rest[Id("RightEye")]) / 2;
        arm = Id("RightArm");
        elbow = Id("RightForeArm");
        hand = Id("RightHand");
        prop = Id("WeaponRight");
        if (parent[elbow] != arm || parent[hand] != elbow || parent[prop] != hand)
            throw new Exception("hierarchy");
        // Lower the unmasked left arm from the reference T-pose.
        int left = Id("LeftArm");
        local[left] = Q.Inverse(basis[parent[left]]) * Swing(rest[Id("LeftForeArm")] - rest[left], new V(-.15f, .05f, -1)) * basis[left];
        using var doc = JsonDocument.Parse(File.ReadAllBytes(curves));
        var root = doc.RootElement;
        fingers = root.GetProperty("fingerBones").GetProperty("r").EnumerateArray().Select(x => Id(x.GetString())).ToArray();
        if (fingers.Length != 19 || root.GetProperty("units").GetString() != "meters")
            throw new Exception("schema");
        foreach (string name in new[]
        {
            "lighting",
            "hold",
            "puff",
            "throw"
        })
            Bake(set, name, root.GetProperty("clips").GetProperty(name));
    }

    void Bake(animAnimSet set, string name, J clip)
    {
        string label = "saw_" + name;
        float duration = clip.GetProperty("duration").GetSingle();
        var frames = clip.GetProperty("frames").EnumerateArray().ToArray();
        float Time(int i) => frames[i].GetProperty("t").GetSingle();
        int count = (int)MathF.Ceiling(duration * 30) + 1;
        var b = new animAnimationBufferCompressed
        {
            Duration = duration,
            NumFrames = (uint)count,
            NumJoints = (ushort)names.Length,
            NumTracks = (ushort)rig.TrackNames.Count,
            IsScaleConstant = true,
            HasRawRotations = true,
            AnimKeys = new(),
            AnimKeysRaw = new(),
            ConstAnimKeys = new(),
            TrackKeys = new(),
            ConstTrackKeys = new(),
            TempBuffer = new(Array.Empty<byte>()),
            DataAddress = new()
        };
        var moving = fingers.Concat(new[] { arm, elbow, hand, prop }).ToHashSet();
        for (ushort i = 0; i < names.Length; i++)
        {
            if (i != prop)
                b.ConstAnimKeys.Add(new animKeyPosition { Idx = i, Position = Red(offset[i]) });
            if (!moving.Contains(i))
                b.ConstAnimKeys.Add(Key(i, 0, local[i]));
        }

        for (ushort i = 0; i < rig.TrackNames.Count; i++)
            b.ConstTrackKeys.Add(new() { TrackIndex = i, Value = rig.ReferenceTracks[i] });
        samples[label] = new();
        int lo = 0;
        var prev = new Q[names.Length];
        float a = offset[elbow].Length(), c = offset[hand].Length();
        for (int n = 0; n < count; n++)
        {
            float t = Math.Min(duration, n / 30f);
            while (lo + 2 < frames.Length && Time(lo + 1) <= t)
                lo++;
            var x = frames[lo];
            var y = frames[lo + 1];
            float u = Math.Clamp((t - Time(lo)) / (Time(lo + 1) - Time(lo)), 0, 1);
            V P(string k) => camera + V.Lerp(Pos(x.GetProperty(k).GetProperty("p")), Pos(y.GetProperty(k).GetProperty("p")), u);
            Q R(string k) => Q.Slerp(Rot(x.GetProperty(k).GetProperty("q")), Rot(y.GetProperty(k).GetProperty("q")), u);
            V target = P("hand_r"), delta = target - rest[arm], axis = V.Normalize(delta), pole = P("pole_r") - rest[arm];
            V side = V.Normalize(pole - axis * V.Dot(axis, pole));
            float d = Math.Clamp(delta.Length(), Math.Abs(a - c) + 1e-6f, a + c);
            float along = (d * d + a * a - c * c) / (2 * d);
            V upper = axis * along + side * MathF.Sqrt(Math.Max(0, a * a - along * along)), lower = axis * d - upper;
            // Align elbow hinge with the bend plane, then flex the forearm.
            Q ua = Swing(rest[elbow] - rest[arm], upper) * basis[arm];
            V h = V.Normalize(upper), bend = V.Normalize(V.Cross(side, axis)), z = V.Transform(-V.UnitZ, ua);
            ua = Q.CreateFromAxisAngle(h, MathF.Atan2(V.Dot(h, V.Cross(z, bend)), V.Dot(z, bend))) * ua;
            Q fa = Swing(V.Transform(offset[hand], ua * local[elbow]), lower) * ua * local[elbow];
            Q wrist = R("hand_r");
            samples[label].Add((t, target, wrist));
            void Put(int i, Q q)
            {
                q = Q.Normalize(q);
                if (!float.IsFinite(q.W))
                    throw new Exception(label + " invalid rotation");
                if (Q.Dot(prev[i], q) < 0)
                    q = -q;
                b.AnimKeysRaw.Add(Key(i, t, q));
                prev[i] = q;
            }

            Put(arm, Q.Inverse(basis[parent[arm]]) * ua);
            Put(elbow, Q.Inverse(ua) * fa);
            Put(hand, Q.Inverse(fa) * wrist);
            b.AnimKeysRaw.Add(new animKeyPosition { Idx = (ushort)prop, Time = t, Position = Red(V.Transform(P("weapon_r") - target, Q.Inverse(wrist))) });
            Put(prop, Q.Inverse(wrist) * R("weapon_r"));
            // Finger orientations are cumulative in the reference hand frame.
            var pose = new Dictionary<int, Q>
            {
                {
                    hand,
                    basis[hand]
                }
            };
            for (int j = 0; j < fingers.Length; j++)
                pose[fingers[j]] = Q.Slerp(Rot(x.GetProperty("fingers_r")[j]), Rot(y.GetProperty("fingers_r")[j]), u);
            foreach (int i in fingers)
                Put(i, Q.Inverse(pose[parent[i]]) * pose[i]);
        }

        // Native compressed streams group all keys of a joint, then sort by time.
        {
            var ordered = b.AnimKeysRaw.OrderBy(k => (ushort)k.Idx).ThenBy(k => (float)k.Time).ToArray();
            b.AnimKeysRaw.Clear();
            foreach (var k in ordered)
                b.AnimKeysRaw.Add(k);
        }

        Store(set, label, b);
    }

    void Store(animAnimSet set, string label, animAnimationBufferCompressed b)
    {
        float duration = b.Duration;
        b.NumAnimKeys = (uint)b.AnimKeys.Count;
        b.NumTrackKeys = (uint)b.TrackKeys.Count;
        b.NumConstAnimKeys = (uint)b.ConstAnimKeys.Count;
        b.NumAnimKeysRaw = (uint)b.AnimKeysRaw.Count;
        b.NumConstTrackKeys = (uint)b.ConstTrackKeys.Count;
        b.WriteBuffer();
        var bytes = b.TempBuffer.Buffer.GetBytes();
        b.DataAddress = new()
        {
            FsetInBytes = 0,
            UnkIndex = (uint)set.AnimationDataChunks.Count,
            ZeInBytes = (uint)bytes.Length
        };
        set.AnimationDataChunks.Add(new() { Buffer = new(bytes) });
        b.TempBuffer = null;
        var anim = new animAnimation
        {
            Name = label,
            Duration = duration,
            AnimBuffer = new(b),
            AnimationType = Enums.animAnimationType.Normal
        };
        set.Animations.Add(new(new animAnimSetEntry { Animation = new(anim) }));
    }

    public void Verify(animAnimSet set)
    {
        foreach (var (label, expected) in samples)
        {
            var anim = set.Animations.Single(e => e.Chunk.Animation.Chunk.Name == label).Chunk.Animation.Chunk;
            var b = (animAnimationBufferCompressed)anim.AnimBuffer.Chunk;
            var addr = b.DataAddress;
            var data = set.AnimationDataChunks[(int)(uint)addr.UnkIndex].Buffer.Buffer.GetBytes();
            if (data.Length != (uint)addr.ZeInBytes)
                throw new Exception("chunk size");
            b.TempBuffer = new(data);
            b.ReadBuffer();
            // The runtime requires joint-major ordering even when a time-grouped FK check would pass.
            if (b.ConstAnimKeys.Any(k => k is animKeyScale) ||
                !b.AnimKeysRaw.SequenceEqual(b.AnimKeysRaw.OrderBy(k => (ushort)k.Idx).ThenBy(k => (float)k.Time)))
                throw new InvalidDataException("Invalid compressed key layout for " + label);
            var ls = new V[names.Length];
            var q = new Q[names.Length];
            var p = new V[names.Length];
            var r = new Q[names.Length];
            void Apply(animKey key)
            {
                int i = key.Idx;
                if (key is animKeyPosition pos)
                    ls[i] = new(pos.Position.X, pos.Position.Y, pos.Position.Z);
                if (key is animKeyRotation rot)
                    q[i] = ReadQ(rot.Rotation);
            }

            foreach (var k in b.ConstAnimKeys)
                Apply(k);
            var groups = b.AnimKeysRaw.GroupBy(k => (float)k.Time).OrderBy(g => g.Key).ToArray();
            if (groups.Length != expected.Count)
                throw new Exception($"frames {groups.Length} vs {expected.Count}");
            float max = 0, peak = 0;
            int clipped = 0;
            for (int n = 0; n < groups.Length; n++)
            {
                var e = expected[n];
                if (Math.Abs(groups[n].Key - e.time) > .0003f || groups[n].Count() != 24)
                    throw new Exception("key time/count " + groups[n].Key + " vs " + e.time);
                foreach (var k in groups[n])
                    Apply(k);
                FK(ls, q, p, r);
                float error = 1000 * V.Distance(p[hand], e.target);
                if (!float.IsFinite(error) || Math.Abs(Q.Dot(r[hand], e.wrist)) < .99999f)
                    throw new Exception("FK " + label + " " + n + " " + error);
                if (error > max)
                {
                    max = error;
                    peak = e.time;
                }

                if (error > .1f)
                    clipped++;
                float reach = offset[elbow].Length() + offset[hand].Length();
                if (Math.Abs(error - Math.Max(0, V.Distance(e.target, rest[arm]) - reach) * 1000) > .1f)
                    throw new Exception("reach " + error);
            }

            Console.WriteLine($"{label} {groups.Length} max={max:F5} mm t={peak:F4} over0.1mm={clipped}");
        }
    }
}

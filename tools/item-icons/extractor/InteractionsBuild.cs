using System.Security.Cryptography;
using System.Text.Json;
using WolvenKit.Common.Services;
using WolvenKit.RED4.Archive.CR2W;
using WolvenKit.RED4.Archive.IO;
using WolvenKit.RED4.CR2W;
using WolvenKit.RED4.Types;

namespace ItemIconExtractor;

internal static class InteractionsBuild
{
    const string Depot = @"cyberrp\interactions\";
    const string BenchTemplate = @"sit_anywhere\workspots\bench_lap_mk.workspot";
    const string RailTemplate = @"lean_anywhere\rail_lean.workspot";
    const string SmokeTemplate = @"sit_smoke\workspots\v_sit_smoke_bench.workspot";
    const string SmokeSet = @"sit_smoke\anims\v_sit_smoke_bench.anims";
    const string Transitions = @"base\animations\player\interactive_scene\player_male__transitions.anims";
    const string EatSet = @"base\animations\quest\side_quests\sq031\sq031_01c_smack_striptease\sq031_01c_smack_striptease__player_male.anims";
    const string BiteSet = @"base\animations\quest\side_quests\sq031\sq031_01a_smack_afterlife\sq031_01a_smack_afterlife__player_male.anims";
    const string DrinkSet = @"base\animations\quest\main_quests\part1\q108\q108_11_thompson\anim\player_johnny\q108_11_thompson__player_johnny.anims";
    static readonly string[] Rigs = [@"base\characters\entities\player\player_man_skeleton.rig", @"base\characters\entities\player\player_woman_skeleton.rig"];

    static CR2WFile Read(byte[] data)
    {
        using var reader = new CR2WReader(new MemoryStream(data));
        reader.ParsingError += e => e is InvalidDefaultValueEventArgs;
        if (reader.ReadFile(out var file) != EFileReadErrorCodes.NoError) throw new InvalidDataException("CR2W read failed");
        return file;
    }
    static byte[] Write(workWorkspotResource resource)
    {
        using var stream = new MemoryStream();
        using (var writer = new CR2WWriter(stream, System.Text.Encoding.UTF8, true)) writer.WriteFile(new CR2WFile { RootChunk = resource });
        return stream.ToArray();
    }
    static workWorkEntryId Id(uint id) => new() { Id = id };
    static IEnumerable<workIEntry> Nodes(workIEntry entry)
    {
        yield return entry;
        if (entry is workIContainerEntry container)
            foreach (var child in container.List)
                foreach (var node in Nodes(child.Chunk)) yield return node;
    }
    static void Check(bool condition, string message) { if (!condition) throw new InvalidDataException(message); }
    static void AddSet(workWorkspotAnimsetEntry rig, string path)
    {
        if (!rig.Animations.Cinematics.Any(a => a.AnimSet.DepotPath == (ResourcePath)path))
            rig.Animations.Cinematics.Add(new animAnimSetupEntry { Priority = 128, AnimSet = new CResourceAsyncReference<animAnimSet>(path) });
        if (!rig.LoadingHandles.Any(a => a.DepotPath == (ResourcePath)path))
            rig.LoadingHandles.Add(new CResourceReference<animAnimSet>(path));
    }
    static void FemaleTransitions(workWorkspotTree tree)
    {
        foreach (var rig in tree.FinalAnimsets.ToArray())
            if (!Rigs.Contains(rig.Rig.DepotPath.GetResolvedText())) tree.FinalAnimsets.Remove(rig);
        foreach (var rig in tree.FinalAnimsets.Where(r => r.Rig.DepotPath == (ResourcePath)Rigs[1])) AddSet(rig, Transitions);
        tree.DisableAutoAnimsetGeneraion = true;
    }
    static void SetAnimations(workWorkspotTree tree, params string[] paths)
    {
        tree.FinalAnimsets.Clear();
        foreach (var path in Rigs)
        {
            var rig = new workWorkspotAnimsetEntry { Rig = new CResourceAsyncReference<animRig>(path) };
            foreach (var set in paths.Distinct()) AddSet(rig, set);
            tree.FinalAnimsets.Add(rig);
        }
        tree.DisableAutoAnimsetGeneraion = true;
    }

    public static int Run(string mods, string game, string output)
    {
        var hashes = new HashService(); hashes.Load();
        var sources = new Dictionary<string, byte[]>();
        var index = new Dictionary<string, (WolvenKit.RED4.Archive.Archive Archive, ulong Key)>();
        void Index(string path, Func<string, bool> select)
        {
            Check(new ArchiveReader().ReadArchive(path, hashes, out var archive) == EFileReadErrorCodes.NoError, "Archive read failed: " + path);
            foreach (var entry in archive.Files.Values.Where(e => select(e.FileName ?? ""))) index[entry.FileName] = (archive, entry.Key);
        }
        byte[] Source(string path)
        {
            if (sources.TryGetValue(path, out var cached)) return cached;
            Check(index.ContainsKey(path), "Missing source: " + path);
            var entry = index[path]; using var stream = new MemoryStream();
            entry.Archive.CopyFileToStream(stream, entry.Key, false);
            var bytes = stream.ToArray(); sources[path] = bytes; return bytes;
        }
        workWorkspotResource Workspot(string path) => (workWorkspotResource)Read(Source(path)).RootChunk;
        var clips = new Dictionary<string, HashSet<string>>();
        HashSet<string> Clips(string path)
        {
            if (!clips.TryGetValue(path, out var names))
            {
                names = ((animAnimSet)Read(Source(path)).RootChunk).Animations.Select(a => a.Chunk.Animation.Chunk.Name.ToString()).ToHashSet();
                clips[path] = names;
            }
            return names;
        }
        foreach (var name in new[] { "Sit_Anywhere", "Lean_Anywher", "Sit_And_Smok" })
            foreach (var path in Directory.GetFiles(Path.Combine(mods, name), "*.archive", SearchOption.AllDirectories).Order())
                Index(path, n => new[] { BenchTemplate, RailTemplate, SmokeTemplate, SmokeSet }.Contains(n));
        foreach (var path in Directory.GetFiles(Path.Combine(game, "archive", "pc", "content"), "*.archive").Order())
        {
            if (Path.GetFileName(path).StartsWith("lang_") || Path.GetFileName(path).StartsWith("audio_")) continue;
            Index(path, n => n.EndsWith(".anims"));
        }
        var bench = Workspot(BenchTemplate); var tree = bench.WorkspotTree.Chunk;
        var root = (workSequence)tree.RootEntry.Chunk;
        root.Id = Id(1); root.List[0].Chunk.Id = Id(10); root.List[2].Chunk.Id = Id(30);
        var smoke = Workspot(SmokeTemplate).WorkspotTree.Chunk;
        var modLoop = (workSequence)((workSequence)smoke.RootEntry.Chunk).List[0].Chunk;
        // The mod's random list pauses between puffs on the idle; in game V's whole body popped once per cycle.
        // A fixed sequence alternates the idle and each puff instead, every clip blending out over 0.5 s.
        var idle = modLoop.IdleAnim;
        var puffs = Nodes(modLoop).OfType<workAnimClip>().Select(c => c.AnimName).ToArray();
        Check(puffs.Length == 4, "Unexpected Sit And Smoke clip count");
        var smokeLoop = new workSequence { LoopInfinitely = true, IdleAnim = idle };
        foreach (var puff in puffs)
        {
            smokeLoop.List.Add(new CHandle<workIEntry>(new workAnimClip { AnimName = idle, BlendOutTime = 0.5f }));
            smokeLoop.List.Add(new CHandle<workIEntry>(new workAnimClip { AnimName = puff, BlendOutTime = 0.5f }));
        }
        uint next = 20; foreach (var node in Nodes(smokeLoop)) node.Id = Id(next++);
        Check(next <= 30, "Smoke ids overlap exit");
        root.List.Insert(1, new CHandle<workIEntry>(new workTagNode { Id = Id(4), Tag = "seat" }));
        root.List.Insert(3, new CHandle<workIEntry>(new workTagNode { Id = Id(29), Tag = "exit" }));
        root.List.Add(new CHandle<workIEntry>(new workTagNode { Id = Id(19), Tag = "smoke" }));
        root.List.Add(new CHandle<workIEntry>(smokeLoop));
        foreach (var rig in tree.FinalAnimsets) AddSet(rig, SmokeSet);
        tree.IdCounter = 30; FemaleTransitions(tree);
        var resources = new Dictionary<string, workWorkspotResource> { ["bench"] = bench, ["couch"] = (workWorkspotResource)Read(Write(bench)).RootChunk };
        var rail = Workspot(RailTemplate); FemaleTransitions(rail.WorkspotTree.Chunk); resources["rail"] = rail;
        // The player side-lean clip has no entry/exit clips of its own: the rail transitions are removed,
        // so V blends straight into the wall pose and out of it (the rail entry looked wrong against a wall).
        const string wallSet = @"base\animations\quest\main_quests\part1\q108\q108_05_backalley\body\q108_05_backalley__player_johnny.anims";
        const string wallClip = "player_johnny__stand_wall_lean270__arms_crossed_front__01";
        Check(Clips(wallSet).Contains(wallClip), "Player wall lean clip missing");
        Console.WriteLine("WALL selected " + wallClip + " <- " + wallSet);
        var wall = (workWorkspotResource)Read(Write(rail)).RootChunk;
        var wallTree = wall.WorkspotTree.Chunk;
        foreach (var node in Nodes(wallTree.RootEntry.Chunk))
        {
            if (node is workSequence seq && seq.IdleAnim == (CName)"stand_rail_lean0__2h_on_rail__01") seq.IdleAnim = wallClip;
            if (node is workAnimClip clip && clip.AnimName == (CName)"stand_rail_lean0__2h_on_rail__01") clip.AnimName = wallClip;
        }
        void DropRailTransitions(workIEntry entry)
        {
            if (entry is not workIContainerEntry container) return;
            for (var i = container.List.Count - 1; i >= 0; i--)
            {
                if ((container.List[i].Chunk is workAnimClip transition && transition.AnimName.GetResolvedText()!.Contains("__to__")
                    && transition.AnimName.GetResolvedText()!.Contains("stand_rail_lean0"))
                    || (container.List[i].Chunk is workExitAnim exit && exit.AnimName.GetResolvedText()!.Contains("stand_rail_lean0")))
                    container.List.RemoveAt(i);
                else DropRailTransitions(container.List[i].Chunk);
            }
        }
        DropRailTransitions(wallTree.RootEntry.Chunk);
        Check(!Nodes(wallTree.RootEntry.Chunk).Any(n => (n is workAnimClip c && c.AnimName.GetResolvedText()!.Contains("rail"))
            || (n is workExitAnim e && e.AnimName.GetResolvedText()!.Contains("rail"))), "Wall still plays a rail clip");
        foreach (var rig in wallTree.FinalAnimsets) AddSet(rig, wallSet);
        FemaleTransitions(wallTree); resources["wall"] = wall;


        workWorkspotResource Consume(string[] sets, params workIEntry[] entries)
        {
            var ws = Workspot(BenchTemplate); var t = ws.WorkspotTree.Chunk;
            var seq = new workSequence { Id = Id(1), LoopInfinitely = false };
            foreach (var entry in entries) seq.List.Add(new CHandle<workIEntry>(entry));
            t.RootEntry = new CHandle<workIEntry>(seq); t.IdCounter = (uint)entries.Length + 1;
            t.GlobalProps.Clear(); t.InitialActions.Clear(); SetAnimations(t, sets); return ws;
        }
        resources["eat"] = Consume([EatSet, BiteSet],
            new workAnimClip { Id = Id(2), AnimName = "stand__2h_on_sides__01__take_pill__03" },
            new workTagNode { Id = Id(3), Tag = "bite" },
            new workAnimClip { Id = Id(4), AnimName = "stand__rh_pill__01__take_pill__01" });
        resources["drink"] = Consume([DrinkSet], new workAnimClip { Id = Id(2), AnimName = "player_johnny__stand__2h_on_sides__01__drink_bottle__01" });

        void Verify(workWorkspotResource ws, string name)
        {
            var t = ws.WorkspotTree.Chunk; var nodes = Nodes(t.RootEntry.Chunk).ToArray();
            Console.WriteLine("VERIFY " + name);
            foreach (var node in nodes) Console.WriteLine($"  {node.GetType().Name} id={node.Id.Id}" + (node is workAnimClip a ? " clip=" + a.AnimName : "") + (node is workSequence s ? " idle=" + s.IdleAnim : ""));
            if (name is "bench" or "couch")
            {
                Check(nodes.Select(n => (uint)n.Id.Id).Distinct().Count() == nodes.Length, "Duplicate entry ids: " + name);
                Check(((workSequence)t.RootEntry.Chunk).List.Select(h => (uint)h.Chunk.Id.Id).SequenceEqual(new uint[] { 10, 4, 2, 29, 30, 19, 20 }), "Invalid seat tree order");
                Check(nodes.OfType<workTagNode>().Any(n => n.Tag == (CName)"exit"), "Missing exit tag");
                Check(nodes.OfType<workTagNode>().Any(n => n.Tag == (CName)"seat" && (uint)n.Id.Id == 4), "Missing seat tag");
                Check(nodes.OfType<workTagNode>().Any(n => n.Tag == (CName)"smoke" && (uint)n.Id.Id == 19), "Missing smoke tag");
                Check(nodes.OfType<workSequence>().Any(n => (uint)n.Id.Id == 20 && n.LoopInfinitely), "Smoke loop missing");
            }
            // Exit animations and container idles do not all inherit workAnimClip.
            var required = nodes.SelectMany(node => node.GetType().GetProperties()
                .Where(p => p.PropertyType == typeof(CName) && (p.Name == "AnimName" || p.Name == "IdleAnim"))
                .Select(p => p.GetValue(node)?.ToString()))
                .Where(n => !string.IsNullOrEmpty(n) && n != "None").Distinct().ToArray();
            Check(t.FinalAnimsets.Count == 2 && Rigs.All(path => t.FinalAnimsets.Any(r => r.Rig.DepotPath == (ResourcePath)path)), "Player rigs missing");
            foreach (var rig in t.FinalAnimsets)
            {
                var sets = rig.Animations.Cinematics.Select(a => a.AnimSet.DepotPath.GetResolvedText()).ToArray();
                Check(sets.All(p => !p.Contains(@"\npc\")), "NPC animset forbidden");
                foreach (var clip in required)
                {
                    var set = sets.FirstOrDefault(p => Clips(p).Contains(clip));
                    Check(set != null, $"Missing clip {clip} for {rig.Rig.DepotPath} in {name}");
                    Console.WriteLine($"CLIP {name} {rig.Rig.DepotPath} {clip} <- {set}");
                }
                if (name is not "eat" and not "drink" && rig.Rig.DepotPath == (ResourcePath)Rigs[1])
                    Check(sets.Contains(Transitions) && rig.LoadingHandles.Any(a => a.DepotPath == (ResourcePath)Transitions), "Female transitions missing");
            }
        }
        Directory.CreateDirectory(output);
        var staging = Path.Combine(output, "source-" + Guid.NewGuid().ToString("N")); Directory.CreateDirectory(staging);
        var expected = new Dictionary<string, byte[]>();
        void Save(string depot, byte[] bytes)
        {
            Check(!depot.StartsWith(@"base\") && !depot.StartsWith(@"ep1\"), "Forbidden output depot: " + depot);
            var path = Path.Combine(staging, depot); Directory.CreateDirectory(Path.GetDirectoryName(path)); File.WriteAllBytes(path, bytes); expected[depot] = bytes;
        }
        foreach (var (name, ws) in resources) { Verify(ws, name); Save(Depot + name + ".workspot", Write(ws)); }
        Save(SmokeSet, Source(SmokeSet));
        var archivePath = Path.Combine(output, "cyberrp_interactions.archive");
        using (var stream = File.Create(archivePath)) Check(new ArchiveWriter(hashes, new WolvenKit.SerilogWrapper()).WriteArchive(new DirectoryInfo(staging), stream), "Pack failed");
        Check(new ArchiveReader().ReadArchive(archivePath, hashes, out var packed) == EFileReadErrorCodes.NoError, "Packed archive read failed");
        Check(packed.Files.Count == expected.Count, "Wrong packed file count");
        // Depot paths are lower case: keep resource names lower case.
        foreach (var entry in packed.Files.Values)
        {
            Check(expected.ContainsKey(entry.FileName), "Unexpected packed path: " + entry.FileName);
            using var stream = new MemoryStream(); packed.CopyFileToStream(stream, entry.Key, false);
            var bytes = stream.ToArray(); Check(bytes.SequenceEqual(expected[entry.FileName]), "Packed bytes differ");
            var file = Read(bytes);
            if (file.RootChunk is workWorkspotResource ws) Verify(ws, Path.GetFileNameWithoutExtension(entry.FileName));
            else Check(file.RootChunk is animAnimSet && entry.FileName == SmokeSet, "Unexpected packed resource");
            Console.WriteLine("VERIFIED " + entry.FileName);
        }
        var places = resources.Keys.Where(n => n != "eat" && n != "drink").ToDictionary(n => n,
            n => n is "bench" or "couch" ? (object)new { workspot = Depot + n + ".workspot", smokeTag = "smoke", exitTag = "exit" } : new { workspot = Depot + n + ".workspot" });
        var manifest = new { places, consumables = new {
            eat = new { workspot = Depot + "eat.workspot", prop = "Items.crowd_burger_half_large", slot = "AttachmentSlots.WeaponRight", propDelayMs = 500, jump = new { tag = "bite", atMs = 2000 } },
            drink = new { workspot = Depot + "drink.workspot", prop = "Items.crowd_bottle_e_beer", slot = "AttachmentSlots.WeaponLeft", propDelayMs = 500 }
        } };
        var shared = Path.GetFullPath(Path.Combine(output, "..", "shared")); Directory.CreateDirectory(shared);
        File.WriteAllText(Path.Combine(shared, "interactions.json"), JsonSerializer.Serialize(manifest, new JsonSerializerOptions { WriteIndented = true }) + "\n");
        var stagingPath = Path.GetFullPath(staging);
        Check(Path.GetDirectoryName(stagingPath) == Path.GetFullPath(output) && Path.GetFileName(stagingPath).StartsWith("source-"), "Staging cleanup outside output directory");
        Directory.Delete(stagingPath, true);
        Console.WriteLine($"PASS {expected.Count} packed CR2W files; {new FileInfo(archivePath).Length} bytes; SHA256={Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(archivePath)))}");
        return 0;
    }
}

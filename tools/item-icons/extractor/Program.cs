// Extracts the inventory icon of every Cyberpunk 2077 `Items.*` record to PNG, plus a map.json.
// Reads the game install only (tweakdb.bin and .archive files). See ../README.md.
using System.Runtime.Loader;

if (args.Length > 0 && args[0] == "--upperbody-build")
{
    if (args.Length != 5 && !(args.Length == 7 && args[5] == "--wolvenkit"))
        throw new ArgumentException("Usage: --upperbody-build <game> <itp archive> <curves.json> <out archive> [--wolvenkit <dir>]");
    var wk = Path.GetFullPath(args.Length == 7 ? args[6] :
        Environment.GetEnvironmentVariable("WOLVENKIT_DIR") ?? @"C:\Games\WolvenKit-10.0.0-beta.1");
    AssemblyLoadContext.Default.Resolving += (ctx, name) =>
    {
        var path = Path.Combine(wk, name.Name + ".dll");
        return File.Exists(path) ? ctx.LoadFromAssemblyPath(path) : null;
    };
    var paths = args.Skip(1).Take(4).Select(Path.GetFullPath).ToArray();
    Directory.SetCurrentDirectory(wk);
    return ItemIconExtractor.UpperBodyBuild.Run(paths[0], paths[1], paths[2], paths[3]);
}

if (args.Length > 0 && args[0] == "--remote-workspots-build")
{
    if (args.Length != 3) throw new ArgumentException("Usage: --remote-workspots-build <game> <resources/cyberrp>");
    var wk = Path.GetFullPath(Environment.GetEnvironmentVariable("WOLVENKIT_DIR") ?? @"C:\Games\WolvenKit-10.0.0-beta.1");
    AssemblyLoadContext.Default.Resolving += (ctx, name) =>
    {
        var path = Path.Combine(wk, name.Name + ".dll");
        return File.Exists(path) ? ctx.LoadFromAssemblyPath(path) : null;
    };
    var game = Path.GetFullPath(args[1]);
    var resource = Path.GetFullPath(args[2]);
    Directory.SetCurrentDirectory(wk);
    return ItemIconExtractor.RemoteWorkspotsBuild.Run(game, resource);
}
if (args.Length > 0 && args[0] == "--interactions-build")
{
    if (args.Length != 4) throw new ArgumentException("Usage: --interactions-build <mods dir> <game> <outDir>");
    var wk = Path.GetFullPath(Environment.GetEnvironmentVariable("WOLVENKIT_DIR") ?? @"C:\Games\WolvenKit-10.0.0-beta.1");
    AssemblyLoadContext.Default.Resolving += (ctx, name) =>
    {
        var path = Path.Combine(wk, name.Name + ".dll");
        return File.Exists(path) ? ctx.LoadFromAssemblyPath(path) : null;
    };
    var mods = Path.GetFullPath(args[1]);
    var game = Path.GetFullPath(args[2]);
    var output = Path.GetFullPath(args[3]);
    Directory.SetCurrentDirectory(wk);
    return ItemIconExtractor.InteractionsBuild.Run(mods, game, output);
}

if (args.Length > 0 && args[0] == "--eyeglow-build")
{
    if (args.Length != 3 && !(args.Length == 5 && args[3] == "--wolvenkit"))
        throw new ArgumentException("Usage: --eyeglow-build <game> <outDir> [--wolvenkit <dir>]");
    var wk = Path.GetFullPath(args.Length == 5 ? args[4] :
        Environment.GetEnvironmentVariable("WOLVENKIT_DIR") ?? @"C:\Games\WolvenKit-10.0.0-beta.1");
    AssemblyLoadContext.Default.Resolving += (ctx, name) =>
    {
        var p = Path.Combine(wk, name.Name + ".dll");
        return File.Exists(p) ? ctx.LoadFromAssemblyPath(p) : null;
    };
    var game = Path.GetFullPath(args[1]);
    var output = Path.GetFullPath(args[2]);
    Directory.SetCurrentDirectory(wk);
    return ItemIconExtractor.EyeGlowBuild.Run(game, output);
}

if (args.Length > 0 && args[0] == "--voicerange-build")
{
    if (args.Length != 3 && !(args.Length == 5 && args[3] == "--wolvenkit"))
        throw new ArgumentException("Usage: --voicerange-build <game> <outDir> [--wolvenkit <dir>]");
    var wk = Path.GetFullPath(args.Length == 5 ? args[4] :
        Environment.GetEnvironmentVariable("WOLVENKIT_DIR") ?? @"C:\Games\WolvenKit-10.0.0-beta.1");
    AssemblyLoadContext.Default.Resolving += (ctx, name) =>
    {
        var p = Path.Combine(wk, name.Name + ".dll");
        return File.Exists(p) ? ctx.LoadFromAssemblyPath(p) : null;
    };
    var game = Path.GetFullPath(args[1]);
    var output = Path.GetFullPath(args[2]);
    // WolvenKit loads its native texture library (DirectXTex) relative to the current directory.
    Directory.SetCurrentDirectory(wk);
    return ItemIconExtractor.VoiceRangeBuild.Run(game, output);
}

if (args.Length > 0 && args[0] == "--emote-catalog")
{
    // --emote-catalog <game> <outJson> [--previous <json>] [--compare <punkmp workspots json>] [--report <md>] [--exclude <txt>] [--loop-archive <archive>] [--wolvenkit <dir>]
    if (args.Length < 3) throw new ArgumentException("Usage: --emote-catalog <game> <outJson> [--previous <json>] [--compare <json>] [--report <md>] [--exclude <txt>] [--loop-archive <archive>] [--wolvenkit <dir>]");
    string Opt(string name) { var i = Array.IndexOf(args, name); return i > 0 && i + 1 < args.Length ? Path.GetFullPath(args[i + 1]) : null; }
    var wk = Opt("--wolvenkit") ?? Environment.GetEnvironmentVariable("WOLVENKIT_DIR") ?? @"C:\Games\WolvenKit-10.0.0-beta.1";
    AssemblyLoadContext.Default.Resolving += (ctx, name) =>
    {
        var p = Path.Combine(wk, name.Name + ".dll");
        return File.Exists(p) ? ctx.LoadFromAssemblyPath(p) : null;
    };
    var game = Path.GetFullPath(args[1]);
    var outJson = Path.GetFullPath(args[2]);
    var exclude = Opt("--exclude") ?? Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "emote-exclude.txt"));
    var previous = Opt("--previous"); var compare = Opt("--compare"); var report = Opt("--report"); var loops = Opt("--loop-archive");
    Directory.SetCurrentDirectory(wk);
    return ItemIconExtractor.EmoteCatalog.Run(game, outJson, previous, compare, report, exclude, loops);
}

var opts = Options.Parse(args);
AssemblyLoadContext.Default.Resolving += (ctx, name) =>
{
    var p = Path.Combine(opts.WolvenKit, name.Name + ".dll");
    return File.Exists(p) ? ctx.LoadFromAssemblyPath(p) : null;
};
// WolvenKit loads its native texture library (DirectXTex) relative to the current directory.
var outDir = Path.GetFullPath(opts.Out);
Directory.SetCurrentDirectory(opts.WolvenKit);
return ItemIconExtractor.Extractor.Run(opts with { Out = outDir });

public record Options(string Game, string WolvenKit, string Out, bool Items = false, bool HolsterMeshes = false, string Catalog = null, string Captures = null, string HolsterOutput = null, bool Vehicles = false)
{
    public static Options Parse(string[] args)
    {
        string game = null, wk = null, outDir = null;
        bool items = false, holsterMeshes = false, vehicles = false;
        string catalog = null, captures = null, holsterOutput = null;
        for (var i = 0; i < args.Length; i++)
        {
            switch (args[i])
            {
                case "--game": game = args[++i]; break;
                case "--wolvenkit": wk = args[++i]; break;
                case "--out": outDir = args[++i]; break;
                case "--vehicles": vehicles = true; break;
                case "--items": items = true; break;
                case "--holster-meshes": holsterMeshes = true; break;
                case "--catalog": catalog = Path.GetFullPath(args[++i]); break;
                case "--captures": captures = Path.GetFullPath(args[++i]); break;
                case "--holster-output": holsterOutput = Path.GetFullPath(args[++i]); break;
                default: throw new ArgumentException("Unknown argument " + args[i] + " (expected --game, --wolvenkit, --out, --vehicles, --items, --holster-meshes, --catalog, --captures, --holster-output)");
            }
        }
        wk ??= Environment.GetEnvironmentVariable("WOLVENKIT_DIR") ?? @"C:\Games\WolvenKit-10.0.0-beta.1";
        game ??= Environment.GetEnvironmentVariable("CP2077_DIR") ?? DetectGame();
        if (new[] { items, holsterMeshes, vehicles }.Count(mode => mode) > 1)
            throw new ArgumentException("Choose --items, --vehicles or --holster-meshes");
        if (holsterMeshes && (catalog == null || captures == null || holsterOutput == null))
            throw new ArgumentException("--holster-meshes requires --catalog, --captures and --holster-output; see README");
        outDir ??= holsterMeshes ? Path.Combine(FindToolDir(), "extractor", "holster-output") : Path.Combine(FindToolDir(), ".out");
        if (game == null || !File.Exists(Path.Combine(game, "r6", "cache", "tweakdb.bin")))
            throw new ArgumentException("Cyberpunk 2077 install not found; pass --game <dir> or set CP2077_DIR");
        if (!File.Exists(Path.Combine(wk, "WolvenKit.RED4.dll")))
            throw new ArgumentException("WolvenKit 10 not found in " + wk + "; pass --wolvenkit <dir> or set WOLVENKIT_DIR");
        return new Options(Path.GetFullPath(game), Path.GetFullPath(wk), outDir, items, holsterMeshes, catalog, captures, holsterOutput, vehicles);
    }

    static string DetectGame()
    {
        if (OperatingSystem.IsWindows())
        {
            using var gog = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SOFTWARE\WOW6432Node\GOG.com\Games");
            foreach (var sub in gog?.GetSubKeyNames() ?? [])
            {
                using var k = gog.OpenSubKey(sub);
                if ((k?.GetValue("gameName") as string) == "Cyberpunk 2077" && k.GetValue("path") is string p && Directory.Exists(p)) return p;
            }
        }
        foreach (var p in new[] {
            @"C:\Program Files (x86)\Steam\steamapps\common\Cyberpunk 2077",
            @"C:\Program Files\Epic Games\Cyberpunk2077",
        })
            if (Directory.Exists(p)) return p;
        return null;
    }

    // tools/item-icons, found from the build output folder (bin/<cfg>/net10.0) or the current directory.
    internal static string FindToolDir()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d != null; d = d.Parent)
            if (File.Exists(Path.Combine(d.FullName, "build-webp.mjs"))) return d.FullName;
        return Directory.GetCurrentDirectory();
    }
}

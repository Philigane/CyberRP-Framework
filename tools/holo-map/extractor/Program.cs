// Extracts the native 3D map of Cyberpunk 2077 (meshes, building cube textures, district outlines)
// into a work folder for ../build.mjs. Reads the game install only. See ../README.md.
using System.Runtime.CompilerServices;
using System.Runtime.Loader;

var opts = Options.Parse(args);
AssemblyLoadContext.Default.Resolving += (ctx, name) =>
{
    var p = Path.Combine(opts.WolvenKit, name.Name + ".dll");
    return File.Exists(p) ? ctx.LoadFromAssemblyPath(p) : null;
};
// WolvenKit loads its native texture library (DirectXTex) relative to the current directory.
var outDir = Path.GetFullPath(opts.Out);
Directory.SetCurrentDirectory(opts.WolvenKit);
return Run(opts with { Out = outDir });

// Kept out of the top-level method so WolvenKit types load after the resolver is installed.
[MethodImpl(MethodImplOptions.NoInlining)]
static int Run(Options opts) => HoloMapExtractor.Extractor.Run(opts);

public record Options(string Game, string WolvenKit, string Out)
{
    public static Options Parse(string[] args)
    {
        string game = null, wk = null, outDir = null;
        for (var i = 0; i < args.Length; i++)
        {
            switch (args[i])
            {
                case "--game": game = args[++i]; break;
                case "--wolvenkit": wk = args[++i]; break;
                case "--out": outDir = args[++i]; break;
                default: throw new ArgumentException("Unknown argument " + args[i] + " (expected --game, --wolvenkit, --out)");
            }
        }
        wk ??= Environment.GetEnvironmentVariable("WOLVENKIT_DIR") ?? @"C:\Games\WolvenKit-10.0.0-beta.1";
        game ??= Environment.GetEnvironmentVariable("CP2077_DIR") ?? DetectGame();
        outDir ??= Path.Combine(FindToolDir(), ".out");
        if (game == null || !Directory.Exists(Path.Combine(game, "archive", "pc", "content")))
            throw new ArgumentException("Cyberpunk 2077 install not found; pass --game <dir> or set CP2077_DIR");
        if (!File.Exists(Path.Combine(wk, "WolvenKit.Modkit.dll")))
            throw new ArgumentException("WolvenKit 10 not found in " + wk + "; pass --wolvenkit <dir> or set WOLVENKIT_DIR");
        return new Options(Path.GetFullPath(game), Path.GetFullPath(wk), outDir);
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

    // tools/holo-map, found from the build output folder (bin/<cfg>/net10.0) or the current directory.
    static string FindToolDir()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d != null; d = d.Parent)
            if (File.Exists(Path.Combine(d.FullName, "build.mjs"))) return d.FullName;
        return Directory.GetCurrentDirectory();
    }
}

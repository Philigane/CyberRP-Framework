// Extracts the static points of interest of the Cyberpunk 2077 world map (shops, ripperdocs, bars,
// apartments, activities...) from the game journal and 03_night_city.poimappins. Reads the game
// install only. See ../README.md.
using System.Runtime.Loader;

var opts = Options.Parse(args);
AssemblyLoadContext.Default.Resolving += (ctx, name) =>
{
    var p = Path.Combine(opts.WolvenKit, name.Name + ".dll");
    return File.Exists(p) ? ctx.LoadFromAssemblyPath(p) : null;
};
var repo = Path.GetFullPath(opts.Repo);
Directory.SetCurrentDirectory(opts.WolvenKit);
return WorldMapPoints.Extractor.Run(opts with { Repo = repo });

public record Options(string Game, string WolvenKit, string Repo)
{
    public static Options Parse(string[] args)
    {
        string game = null, wk = null, repo = null;
        for (var i = 0; i < args.Length; i++)
        {
            switch (args[i])
            {
                case "--game": game = args[++i]; break;
                case "--wolvenkit": wk = args[++i]; break;
                case "--repo": repo = args[++i]; break;
                default: throw new ArgumentException("Unknown argument " + args[i] + " (expected --game, --wolvenkit, --repo)");
            }
        }
        wk ??= Environment.GetEnvironmentVariable("WOLVENKIT_DIR") ?? @"C:\Games\WolvenKit-10.0.0-beta.1";
        game ??= Environment.GetEnvironmentVariable("CP2077_DIR") ?? DetectGame();
        repo ??= FindRepo();
        if (game == null || !Directory.Exists(Path.Combine(game, "archive", "pc", "content")))
            throw new ArgumentException("Cyberpunk 2077 install not found; pass --game <dir> or set CP2077_DIR");
        if (!File.Exists(Path.Combine(wk, "WolvenKit.RED4.dll")))
            throw new ArgumentException("WolvenKit 10 not found in " + wk + "; pass --wolvenkit <dir> or set WOLVENKIT_DIR");
        if (repo == null) throw new ArgumentException("Repository root not found; pass --repo <dir>");
        return new Options(game, wk, repo);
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

    // The repository root, found from the build output folder or the current directory.
    static string FindRepo()
    {
        foreach (var start in new[] { AppContext.BaseDirectory, Directory.GetCurrentDirectory() })
            for (var d = new DirectoryInfo(start); d != null; d = d.Parent)
                if (File.Exists(Path.Combine(d.FullName, "pnpm-workspace.yaml"))) return d.FullName;
        return null;
    }
}

using System.Buffers.Binary;
using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Lumina;
using Lumina.Data.Files;

// Read-only game icon exporter. PNG encoding preserves alpha, swaps BGRA to RGBA.
if (args.Length != 3) {
    Console.Error.WriteLine("Usage: IconExport SQPACK TEXTURE_PLAN_JSON OUTPUT_DIRECTORY");
    return 2;
}
var paths = JsonSerializer.Deserialize<string[]>(File.ReadAllText(args[1])) ?? [];
if (paths.Length == 0 || paths.Length > 100000 ||
    paths.Distinct(StringComparer.Ordinal).Count() != paths.Length ||
    paths.Any(p => !Regex.IsMatch(p, @"\Aui/icon/[0-9]{6}/[0-9]{6}(?:_hr1)?\.tex\z")))
    throw new InvalidDataException("Invalid icon texture plan");
var sqpack = Path.GetFullPath(args[0]);
var root = Path.GetFullPath(args[2]);
if (!Directory.Exists(sqpack) || !Directory.Exists(root)) throw new DirectoryNotFoundException();
if (root == sqpack || root.StartsWith(sqpack + Path.DirectorySeparatorChar, StringComparison.Ordinal))
    throw new InvalidOperationException("Export must be outside game archives");
using var game = new GameData(sqpack, new LuminaOptions { CacheFileResources = false });
var failures = new List<object>();
int exported = 0, missing = 0, reused = 0;
foreach (var p in paths) {
    var target = Path.Combine(root, Path.ChangeExtension(p, ".png"));
    try {
        if (File.Exists(target)) {
            // Previous completed outputs are kept; the orchestrator verifies the PNG.
            reused++;
            continue;
        }
        var tex = game.GetFile<TexFile>(p);
        if (tex == null) {
            missing++;
            failures.Add(new { texture = p, status = "missing" });
            continue;
        }
        int width = tex.Header.Width, height = tex.Header.Height;
        if (width < 1 || height < 1 || width > 4096 || height > 4096)
            throw new InvalidDataException("Unexpected icon dimensions");
        var data = tex.ImageData;
        if (data.Length != checked(width * height * 4))
            throw new InvalidDataException("Unexpected BGRA byte length");
        Directory.CreateDirectory(Path.GetDirectoryName(target)!);
        string temporary = target + ".partial";
        try {
            using (var stream = File.Create(temporary)) WritePng(stream, width, height, data);
            File.Move(temporary, target, false);
        } finally { if (File.Exists(temporary)) File.Delete(temporary); }
        exported++;
    } catch (Exception ex) {
        failures.Add(new { texture = p, status = "failed", error = ex.GetType().Name + ": " + ex.Message });
    } finally {
        int done = exported + reused + failures.Count;
        if (done % 250 == 0 || done == paths.Length)
            Console.WriteLine($"ICONS {done}/{paths.Length} exported={exported} reused={reused} missing={missing} failed={failures.Count - missing}");
    }
}
File.WriteAllText(Path.Combine(root, "icon-export-report.json"),
    JsonSerializer.Serialize(new { requested = paths.Length, exported, reused, missing, failed = failures.Count - missing, failures },
    new JsonSerializerOptions { WriteIndented = true }));
return failures.Count == 0 ? 0 : 3;

static void WritePng(Stream output, int width, int height, byte[] bgra) {
    output.Write(new byte[] { 137,80,78,71,13,10,26,10 });
    var header = new byte[13];
    BinaryPrimitives.WriteInt32BigEndian(header.AsSpan(0,4), width);
    BinaryPrimitives.WriteInt32BigEndian(header.AsSpan(4,4), height);
    header[8] = 8; header[9] = 6;
    Chunk(output, "IHDR", header);
    using var compressed = new MemoryStream();
    using (var z = new ZLibStream(compressed, CompressionLevel.Fastest, true)) {
        var row = new byte[width * 4 + 1]; // PNG filter 0
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                int i = (y * width + x) * 4, j = 1 + x * 4;
                row[j] = bgra[i + 2]; row[j + 1] = bgra[i + 1]; row[j + 2] = bgra[i]; row[j + 3] = bgra[i + 3];
            }
            z.Write(row);
        }
    }
    Chunk(output, "IDAT", compressed.ToArray());
    Chunk(output, "IEND", []);
}

static void Chunk(Stream output, string type, byte[] data) {
    Span<byte> value = stackalloc byte[4];
    BinaryPrimitives.WriteInt32BigEndian(value, data.Length); output.Write(value);
    var name = Encoding.ASCII.GetBytes(type); output.Write(name); output.Write(data);
    uint crc = 0xffffffffu;
    foreach (byte b in name) crc = Crc(crc, b);
    foreach (byte b in data) crc = Crc(crc, b);
    BinaryPrimitives.WriteUInt32BigEndian(value, ~crc); output.Write(value);
}
static uint Crc(uint crc, byte b) {
    crc ^= b;
    for (int i = 0; i < 8; i++) crc = (crc >> 1) ^ ((crc & 1) != 0 ? 0xedb88320u : 0u);
    return crc;
}

// Prints whether macOS says each file has reached iCloud, one JSON object per line.
// Usage: sync-status <path>...
import Foundation
let keys: Set<URLResourceKey> = [.isUbiquitousItemKey, .ubiquitousItemIsUploadedKey, .ubiquitousItemIsUploadingKey]
for path in CommandLine.arguments.dropFirst() {
  var out: [String: Any] = [:]
  do {
    let values = try URL(fileURLWithPath: path).resourceValues(forKeys: keys)
    out["synced"] = values.isUbiquitousItem ?? false
    out["uploaded"] = values.ubiquitousItemIsUploaded ?? false
    out["uploading"] = values.ubiquitousItemIsUploading ?? false
  } catch { let error = error as NSError; out["error"] = "\(error.domain) \(error.code)" }
  print(String(data: try! JSONSerialization.data(withJSONObject: out, options: .sortedKeys), encoding: .utf8)!)
}

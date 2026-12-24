// Prints the sync state macOS reports for each path, one JSON object per line.
// Usage: sync-status <path>...            read the state
//        sync-status --evict <path>...    drop the local copy (keeps the cloud copy)
import Foundation
var args = Array(CommandLine.arguments.dropFirst())
let evict = args.first == "--evict"
if evict { args.removeFirst() }
let keys: Set<URLResourceKey> = [.isUbiquitousItemKey, .ubiquitousItemIsUploadedKey, .ubiquitousItemIsUploadingKey,
  .ubiquitousItemUploadingErrorKey, .ubiquitousItemDownloadingStatusKey, .ubiquitousItemIsDownloadingKey,
  .ubiquitousItemHasUnresolvedConflictsKey]
for path in args {
  var out: [String: Any] = ["path": path]
  let url = URL(fileURLWithPath: path)
  do {
    if evict { try FileManager.default.evictUbiquitousItem(at: url) }
    let v = try url.resourceValues(forKeys: keys)
    out["synced"] = v.isUbiquitousItem
    out["uploaded"] = v.ubiquitousItemIsUploaded
    out["uploading"] = v.ubiquitousItemIsUploading
    out["downloading"] = v.ubiquitousItemIsDownloading
    out["download"] = v.ubiquitousItemDownloadingStatus?.rawValue
    out["conflicts"] = v.ubiquitousItemHasUnresolvedConflicts
    if let e = v.ubiquitousItemUploadingError { out["uploadError"] = "\(e.domain) \(e.code)" }
  } catch { let e = error as NSError; out["error"] = "\(e.domain) \(e.code)" }
  print(String(data: try! JSONSerialization.data(withJSONObject: out.compactMapValues { $0 }, options: .sortedKeys), encoding: .utf8)!)
}

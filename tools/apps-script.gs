// Job Tracker iPad sync. Paste into a new Apps Script project (script.google.com), set SECRET, then
// Deploy > New deployment > Web app > Execute as: Me > Who has access: Anyone. Copy the /exec link into the iPad app.
var SECRET = "CHANGE-ME";
var ROOT = "Jobs";

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (!d || d.key !== SECRET) return out({ok: false, error: "Wrong sync key."});
    if (d.action === "ping") return out({ok: true, root: "My Drive/" + ROOT});
    if (d.action === "list") return out({ok: true, jobs: listJobs()});
    if (d.action === "get") return out(getFile(d));
    if (d.action !== "file") return out({ok: false, error: "Unknown action."});
    var root = sub(DriveApp.getRootFolder(), ROOT);
    var client = sub(root, d.client || "No client");
    var job = jobFolder(client, d.title || "Job", d.jobId);
    var folder = d.folder ? sub(job, d.folder) : job;
    var name = String(d.name || "file").slice(0, 120);
    var blob = d.b64 ? Utilities.newBlob(Utilities.base64Decode(d.b64), d.mime || "application/octet-stream", name)
                     : Utilities.newBlob(d.text || "", d.mime || "text/plain", name);
    var it = folder.getFilesByName(name);
    if (it.hasNext()) { var f = it.next(); if (d.b64) { f.setTrashed(true); folder.createFile(blob); } else { f.setContent(d.text || ""); } }
    else folder.createFile(blob);
    return out({ok: true});
  } catch (err) {
    return out({ok: false, error: String(err && err.message || err)});
  }
}
// Every job.json under Jobs, so another device (phone / iPad) can pull the latest.
function listJobs() {
  var res = [], root = sub(DriveApp.getRootFolder(), ROOT), cs = root.getFolders();
  while (cs.hasNext()) { var c = cs.next(), js = c.getFolders();
    while (js.hasNext()) { var j = js.next(), desc = j.getDescription() || ""; if (desc.indexOf("job:") !== 0) continue;
      var it = j.getFilesByName("job.json"); if (!it.hasNext()) continue; var f = it.next();
      res.push({jobId: desc.slice(4), updated: f.getLastUpdated().toISOString(), text: f.getBlob().getDataAsString()}); } }
  return res;
}
function getFile(d) {
  var root = sub(DriveApp.getRootFolder(), ROOT), cs = root.getFolders();
  while (cs.hasNext()) { var js = cs.next().getFolders();
    while (js.hasNext()) { var j = js.next(); if (j.getDescription() !== "job:" + d.jobId) continue;
      var folder = d.folder ? j.getFoldersByName(d.folder) : null; var base = folder ? (folder.hasNext() ? folder.next() : null) : j;
      if (!base) return {ok: false, error: "No such folder."};
      var it = base.getFilesByName(d.name); if (!it.hasNext()) return {ok: false, error: "No such file."};
      return {ok: true, b64: Utilities.base64Encode(it.next().getBlob().getBytes())}; } }
  return {ok: false, error: "No such job."};
}
function doGet() { return out({ok: true, app: "job-tracker-sync"}); }
function sub(parent, name) { var it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : parent.createFolder(name); }
// One folder per job; the job id is kept in the folder description so a renamed job keeps its folder.
function jobFolder(client, title, id) {
  var it = client.getFolders();
  while (it.hasNext()) { var f = it.next(); if (f.getDescription() === "job:" + id) { if (f.getName() !== title) f.setName(title); return f; } }
  var nf = client.createFolder(title); nf.setDescription("job:" + id); return nf;
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

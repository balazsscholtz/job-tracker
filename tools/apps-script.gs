// Job Tracker iPad sync. Paste into a new Apps Script project (script.google.com), set SECRET, then
// Deploy > New deployment > Web app > Execute as: Me > Who has access: Anyone. Copy the /exec link into the iPad app.
var SECRET = "CHANGE-ME";
var ROOT = "Jobs";

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (!d || d.key !== SECRET) return out({ok: false, error: "Wrong sync key."});
    if (d.action === "ping") return out({ok: true, root: "My Drive/" + ROOT});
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
function doGet() { return out({ok: true, app: "job-tracker-sync"}); }
function sub(parent, name) { var it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : parent.createFolder(name); }
// One folder per job; the job id is kept in the folder description so a renamed job keeps its folder.
function jobFolder(client, title, id) {
  var it = client.getFolders();
  while (it.hasNext()) { var f = it.next(); if (f.getDescription() === "job:" + id) { if (f.getName() !== title) f.setName(title); return f; } }
  var nf = client.createFolder(title); nf.setDescription("job:" + id); return nf;
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

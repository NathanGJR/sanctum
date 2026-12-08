// Converts PowerPoint / Keynote / ODP files to PDF so the UI can rasterise each slide.
// Tries, in order: LibreOffice (Mac & Windows), Microsoft PowerPoint (Windows COM / Mac AppleScript), Keynote (Mac).
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const isMac = process.platform === 'darwin';
const isWin = process.platform === 'win32';

function run(cmd, args, timeout = 180000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout, windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr || err.message).toString().trim()));
      else resolve(stdout);
    });
  });
}

function findSoffice() {
  const candidates = isMac
    ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice']
    : isWin
      ? [
          'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
          'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
        ]
      : ['/usr/bin/soffice', '/usr/local/bin/soffice', '/snap/bin/libreoffice'];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

const hasApp = (name) => isMac && fs.existsSync(`/Applications/${name}.app`);

function availableConverters() {
  const list = [];
  if (findSoffice()) list.push('LibreOffice');
  if (isWin) list.push('PowerPoint (if installed)');
  if (hasApp('Microsoft PowerPoint')) list.push('PowerPoint');
  if (hasApp('Keynote')) list.push('Keynote');
  return list;
}

async function toPdf(input, tmpDir) {
  const ext = path.extname(input).toLowerCase();
  if (ext === '.pdf') return input;
  const outDir = path.join(tmpDir, 'conv-' + Date.now());
  fs.mkdirSync(outDir, { recursive: true });
  const outPdf = path.join(outDir, path.basename(input, ext) + '.pdf');
  const errors = [];

  const soffice = findSoffice();
  if (soffice && ext !== '.key') {
    try {
      await run(soffice, ['--headless', '--convert-to', 'pdf', '--outdir', outDir, input]);
      if (fs.existsSync(outPdf)) return outPdf;
    } catch (e) {
      errors.push('LibreOffice: ' + e.message);
    }
  }

  if (isWin && ext !== '.key') {
    const esc = (s) => s.replace(/'/g, "''");
    const ps = `$ErrorActionPreference='Stop'; $app = New-Object -ComObject PowerPoint.Application; ` +
      `$p = $app.Presentations.Open('${esc(input)}', $true, $false, $false); ` +
      `$p.SaveAs('${esc(outPdf)}', 32); $p.Close(); $app.Quit()`;
    try {
      await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps]);
      if (fs.existsSync(outPdf)) return outPdf;
    } catch (e) {
      errors.push('PowerPoint: ' + e.message);
    }
  }

  if (isMac && hasApp('Keynote')) {
    const script = `
      set inFile to POSIX file "${input.replace(/"/g, '\\"')}"
      set outFile to POSIX file "${outPdf.replace(/"/g, '\\"')}"
      tell application "Keynote"
        set d to open inFile
        export d to outFile as PDF
        close d saving no
      end tell`;
    try {
      await run('osascript', ['-e', script]);
      if (fs.existsSync(outPdf)) return outPdf;
    } catch (e) {
      errors.push('Keynote: ' + e.message);
    }
  }

  if (isMac && hasApp('Microsoft PowerPoint') && ext !== '.key') {
    const script = `
      tell application "Microsoft PowerPoint"
        open POSIX file "${input.replace(/"/g, '\\"')}"
        save active presentation in POSIX file "${outPdf.replace(/"/g, '\\"')}" as save as PDF
        close active presentation saving no
      end tell`;
    try {
      await run('osascript', ['-e', script]);
      if (fs.existsSync(outPdf)) return outPdf;
    } catch (e) {
      errors.push('PowerPoint: ' + e.message);
    }
  }

  throw new Error(
    'Could not convert this presentation. Install the free LibreOffice (libreoffice.org), or open it in ' +
      'PowerPoint/Keynote and use File → Export as PDF, then import the PDF.' +
      (errors.length ? '\n\nDetails: ' + errors.join(' | ') : '')
  );
}

module.exports = { toPdf, availableConverters };

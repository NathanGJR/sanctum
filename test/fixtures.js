// Test data for the smoke test: a small PowerPoint file, songs as Holyrics' API returns them, and an OpenLyrics file.
const http = require('http');

// ------------------------------------------------------------------ a minimal .pptx (a zip of XML)
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = t[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
})();

/** files: { name: string | Buffer } → a zip Buffer (stored, no compression). */
function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const nm = Buffer.from(name, 'utf8');
    const crc = CRC(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nm.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nm.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nm, data);
    centrals.push(central, nm);
    offset += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (list) =>
  `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list
    .map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`)
    .join('')}</Relationships>`;
const xfrm = (x, y, w, h) => `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`;

/**
 * Three slides (16:9): a designed welcome slide (picture, shape, title, bullets, a table that is left out),
 * a hidden slide, and a slide that takes its gradient background and title style from the master.
 */
function makePptx(photoPng) {
  const slide1 = `<?xml version="1.0" encoding="UTF-8"?><p:sld ${NS}><p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="1E3A5F"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
      <p:pic><p:nvPicPr><p:cNvPr id="2" name="Photo"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
        <p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
        <p:spPr>${xfrm(6400800, 1371600, 5181600, 4114800)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>
      <p:sp><p:nvSpPr><p:cNvPr id="3" name="Bar"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr>${xfrm(609600, 2286000, 1219200, 76200)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:schemeClr val="accent2"/></a:solidFill></p:spPr></p:sp>
      <p:sp><p:nvSpPr><p:cNvPr id="4" name="Title 1"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:spPr>${xfrm(609600, 914400, 5486400, 1219200)}</p:spPr>
        <p:txBody><a:bodyPr anchor="b"/><a:p><a:r><a:rPr lang="en-US" sz="5400" b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:rPr><a:t>Welcome Home</a:t></a:r></a:p></p:txBody></p:sp>
      <p:sp><p:nvSpPr><p:cNvPr id="5" name="Body"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr>${xfrm(609600, 2590800, 5486400, 2743200)}</p:spPr>
        <p:txBody><a:bodyPr/>
          <a:p><a:pPr marL="285750" indent="-285750"><a:buChar char="•"/></a:pPr><a:r><a:rPr sz="2800"><a:solidFill><a:schemeClr val="accent1"><a:lumMod val="40000"/><a:lumOff val="60000"/></a:schemeClr></a:solidFill></a:rPr><a:t>Coffee &amp; tea after the service</a:t></a:r></a:p>
          <a:p><a:pPr marL="285750" indent="-285750"><a:buChar char="•"/></a:pPr><a:r><a:rPr sz="2800" i="1"><a:solidFill><a:srgbClr val="F2C16B"/></a:solidFill></a:rPr><a:t>Youth night on Friday</a:t></a:r></a:p>
        </p:txBody></p:sp>
      <p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="6" name="Table"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>${xfrm(0, 5943600, 2000000, 600000).replace(/a:xfrm/g, 'p:xfrm')}
        <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl/></a:graphicData></a:graphic></p:graphicFrame>
    </p:spTree></p:cSld></p:sld>`;
  const slide2 = `<?xml version="1.0" encoding="UTF-8"?><p:sld ${NS} show="0"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
      <p:sp><p:nvSpPr><p:cNvPr id="2" name="T"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:t>Hidden slide</a:t></a:r></a:p></p:txBody></p:sp>
    </p:spTree></p:cSld></p:sld>`;
  const slide3 = `<?xml version="1.0" encoding="UTF-8"?><p:sld ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
      <p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="en-US"/><a:t>Let us pray</a:t></a:r></a:p></p:txBody></p:sp>
    </p:spTree></p:cSld></p:sld>`;
  const layout = `<?xml version="1.0" encoding="UTF-8"?><p:sldLayout ${NS}><p:cSld name="Title Only"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
      <p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr>${xfrm(838200, 2286000, 10515600, 2286000)}</p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:lstStyle><a:lvl1pPr algn="ctr"><a:defRPr/></a:lvl1pPr></a:lstStyle><a:p/></p:txBody></p:sp>
    </p:spTree></p:cSld></p:sldLayout>`;
  const master = `<?xml version="1.0" encoding="UTF-8"?><p:sldMaster ${NS}><p:cSld>
      <p:bg><p:bgPr><a:gradFill><a:gsLst><a:gs pos="0"><a:schemeClr val="accent1"/></a:gs><a:gs pos="100000"><a:srgbClr val="0B1020"/></a:gs></a:gsLst><a:lin ang="5400000"/></a:gradFill></p:bgPr></p:bg>
      <p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
    <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
    <p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="6600" b="1"><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle>
      <p:bodyStyle><a:lvl1pPr><a:defRPr sz="2800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill></a:defRPr></a:lvl1pPr></p:bodyStyle><p:otherStyle/></p:txStyles></p:sldMaster>`;
  const theme = `<?xml version="1.0" encoding="UTF-8"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Test"><a:themeElements>
      <a:clrScheme name="Test"><a:dk1><a:srgbClr val="111111"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F2937"/></a:dk2><a:lt2><a:srgbClr val="E5E7EB"/></a:lt2>
        <a:accent1><a:srgbClr val="3B5BDB"/></a:accent1><a:accent2><a:srgbClr val="F2C16B"/></a:accent2><a:accent3><a:srgbClr val="2F9E44"/></a:accent3><a:accent4><a:srgbClr val="E8590C"/></a:accent4>
        <a:accent5><a:srgbClr val="7048E8"/></a:accent5><a:accent6><a:srgbClr val="1098AD"/></a:accent6><a:hlink><a:srgbClr val="0000FF"/></a:hlink><a:folHlink><a:srgbClr val="800080"/></a:folHlink></a:clrScheme>
      <a:fontScheme name="Test"><a:majorFont><a:latin typeface="Montserrat"/></a:majorFont><a:minorFont><a:latin typeface="Lora"/></a:minorFont></a:fontScheme>
    </a:themeElements></a:theme>`;
  return zip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    'ppt/presentation.xml': `<?xml version="1.0" encoding="UTF-8"?><p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
      <p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId3"/><p:sldId id="258" r:id="rId4"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'slide', 'slides/slide1.xml'], ['rId3', 'slide', 'slides/slide2.xml'], ['rId4', 'slide', 'slides/slide3.xml']]),
    'ppt/slides/slide1.xml': slide1,
    'ppt/slides/_rels/slide1.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'image', '../media/image1.jpeg']]),
    'ppt/slides/slide2.xml': slide2,
    'ppt/slides/_rels/slide2.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]),
    'ppt/slides/slide3.xml': slide3,
    'ppt/slides/_rels/slide3.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]),
    'ppt/slideLayouts/slideLayout1.xml': layout,
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]),
    'ppt/slideMasters/slideMaster1.xml': master,
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]),
    'ppt/theme/theme1.xml': theme,
    'ppt/media/image1.jpeg': photoPng,
  });
}

// ------------------------------------------------------------------ Holyrics (its API Server, as documented)
const HOLYRICS_SONGS = [
  {
    id: 101,
    title: 'Great Is Thy Faithfulness',
    artist: 'Thomas Chisholm',
    author: 'William Runyan',
    copyright: 'Public domain',
    order: '1,2,3,4,3',
    archived: false,
    slides: [
      { text: 'Great is Thy faithfulness, O God my Father\nThere is no shadow of turning with Thee', slide_description: 'Verse 1' },
      { text: 'Thou changest not, Thy compassions they fail not\nAs Thou hast been, Thou forever wilt be', slide_description: 'Verse 1' },
      { text: 'Great is Thy faithfulness! Great is Thy faithfulness!\nMorning by morning new mercies I see\nAll I have needed Thy hand hath provided\nGreat is Thy faithfulness, Lord, unto me!', slide_description: 'Chorus' },
      { text: 'Summer and winter and springtime and harvest\nSun, moon and stars in their courses above', slide_description: 'Verse 2' },
    ],
  },
  { id: 102, title: 'Old song nobody sings', archived: true, slides: [{ text: 'archived', slide_description: '' }] },
  // An older Holyrics lists this one without its words; Sanctum fetches them with GetLyrics.
  { id: 103, title: 'Doxology', artist: 'Thomas Ken' },
];
const HOLYRICS_LYRICS = {
  103: { id: 103, title: 'Doxology', slides: [{ text: 'Praise God from whom all blessings flow\nPraise Him all creatures here below', slide_description: '' }] },
};

/** A stand-in for Holyrics' API Server. Returns { server, port, calls }. */
async function fakeHolyrics(token) {
  const calls = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      const action = u.pathname.replace('/api/', '');
      calls.push({ method: req.method, action, token: u.searchParams.get('token'), type: req.headers['content-type'], body });
      res.setHeader('Content-Type', 'application/json');
      if (u.searchParams.get('token') !== token) return res.end(JSON.stringify({ status: 'error', error: 'invalid token' }));
      if (action === 'GetSongs') return res.end(JSON.stringify({ status: 'ok', data: JSON.parse(JSON.stringify(HOLYRICS_SONGS)) }));
      if (action === 'GetLyrics') return res.end(JSON.stringify({ status: 'ok', data: HOLYRICS_LYRICS[JSON.parse(body || '{}').id] || null }));
      res.end(JSON.stringify({ status: 'error', error: 'unknown action' }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, port: server.address().port, calls };
}

/** A stand-in for vMix's Web API: records every function call. */
async function fakeVmix() {
  const calls = [];
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    calls.push({ fn: u.searchParams.get('Function'), input: u.searchParams.get('Input'), value: u.searchParams.get('Value') });
    res.end('<vmix></vmix>');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, port: server.address().port, calls };
}

const OPENLYRICS = `<?xml version="1.0" encoding="UTF-8"?>
<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.8">
  <properties><titles><title>Be Thou My Vision</title></titles><authors><author>Mary Byrne</author><author>Eleanor Hull</author></authors><verseOrder>v1 c v2 c</verseOrder></properties>
  <lyrics>
    <verse name="v1"><lines>Be Thou my vision, O Lord of my heart<br/>Naught be all else to me, save that Thou art</lines></verse>
    <verse name="c"><lines>High King of heaven, my victory won<br/>May I reach heaven's joys, O bright heaven's Sun</lines></verse>
    <verse name="v2"><lines>Riches I heed not, nor man's empty praise<br/>Thou mine inheritance, now and always</lines></verse>
  </lyrics>
</song>`;

module.exports = { makePptx, fakeHolyrics, fakeVmix, OPENLYRICS, zip };

/* Minimal offline writer for the fixed, values-only V3 research snapshot.
   Inline text stays literal. No formulas, macros, remote fonts or external links. */
(function(root){
  "use strict";
  const xml=s=>String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,"").replace(/_x[0-9a-f]{4}_/gi,v=>"_x005F_"+v.slice(1))
    .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  function col(n){
    let s="";
    while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}
    return s;
  }

  // ZIP STORE, sufficient for small survey tables. All part names are ASCII.
  function pack(parts){
    const encoder=new TextEncoder(),files=[],directory=[];
    const le=(n,size=4)=>Uint8Array.from({length:size},(_,i)=>n>>>(8*i)&255);
    const word=n=>le(n,2);
    const crcTable=Array.from({length:256},(_,c)=>{
      for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);
      return c;
    });
    let offset=0;
    for(const [path,source] of Object.entries(parts)){
      const name=encoder.encode(path),bytes=encoder.encode(source);
      let crc=-1;
      for(const b of bytes)crc=(crc>>>8)^crcTable[(crc^b)&255];
      const fields=[word(20),word(0),word(0),word(0),word(33),le(~crc),le(bytes.length),le(bytes.length),word(name.length),word(0)];
      files.push(le(0x04034b50),...fields,name,bytes);
      directory.push(le(0x02014b50),word(20),...fields,word(0),word(0),word(0),le(0),le(offset),name);
      offset+=30+name.length+bytes.length;
    }
    const n=Object.keys(parts).length,dirSize=directory.reduce((v,p)=>v+p.length,0);
    return new Blob([...files,...directory,le(0x06054b50),le(0),word(n),word(n),le(dirSize),le(offset),word(0)],
      {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  }
  const main="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const relations=body=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+body+'</Relationships>';
  const link=(id,type,target)=>'<Relationship Id="rId'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>';
  const colors=["173950","EAF5F6","D6EBEC","D5DCE5","EDEAF5","FFE1A8","F6F9FC","C9EFEB","88DAD5","44BEBB","087F87","075260"];
  function styles(){
    const font=(color,bold)=>'<font>'+(bold?'<b/>':'')+'<sz val="10"/><color rgb="FF'+color+'"/><name val="Helvetica Neue"/></font>';
    const fill=color=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+color+'"/><bgColor indexed="64"/></patternFill></fill>';
    const xf=(fillId=0,fontId=0,align="general",fmt=0,border=0)=>
      '<xf xfId="0" fontId="'+fontId+'" fillId="'+fillId+'" borderId="'+border+'" numFmtId="'+fmt+'" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1" applyFill="1"><alignment horizontal="'+align+'" vertical="center" wrapText="1"/></xf>';
    const formats=[xf(),xf(2,1,"center",0,1),xf(3),xf(4,2,"center"),
      xf(5,2,"center"),xf(6,2,"center"),xf(7,2,"center"),xf(8,3,"center"),
      ...[9,10,11,12,13].map(id=>xf(id,id>=12?1:2,"center")),
      xf(4,2,"left"),xf(0,0,"right",10),xf(0,0,"right",164),xf(7,2,"left"),
      ...[8,9,10,11,12,13].map(id=>xf(id,id>=12?1:2,"center",164))];
    return '<styleSheet xmlns="'+main+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0000"/></numFmts>'+
      '<fonts count="4">'+font("173950")+font("FFFFFF",true)+font("103B49",true)+font("607487")+'</fonts>'+
      '<fills count="'+(2+colors.length)+'"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+colors.map(fill).join("")+'</fills>'+
      '<borders count="2"><border/><border><right style="thin"><color rgb="FFFFFFFF"/></right><bottom style="medium"><color rgb="FF008B92"/></bottom></border></borders>'+
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+formats.length+'">'+formats.join("")+'</cellXfs>'+
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  }
  function sheet({headers,rows,widths,matrix,grouped,percent=[],color="008B92"}){
    const end=col(headers.length)+(rows.length+1);
    const width=i=>widths[i]||widths.at(-1);
    function style(v,i,j,row){
      if(!i)return 1;
      if(matrix){
        if(!j)return 3;
        if(v==="NA")return 6;
        if(matrix==="jaccard")return 17+Math.round(v*5);
        if(matrix==="counts")return 3;
        if(v==="–")return 4;
        if(v==="×")return 5;
        if(v==="?")return 6;
        if(v===0)return 7;
        return matrix==="binary"?11:7+Math.max(1,Math.min(5,Math.round(v)));
      }
      if(v==="Ausstehend"||v==="Nicht ausgewiesen")return 16;
      if(typeof v==="number"){
        if(percent.includes(j)||row[j+1]==="%")return 14;
        if(!Number.isInteger(v))return 15;
      }
      if(grouped&&row[0]!==rows[i-2]?.[0])return 13;
      return i%2?0:2;
    }
    const data=[headers,...rows].map((row,i)=>{
      const detail=grouped&&i>1&&row[0]===rows[i-2][0];
      const lines=Math.max(1,...row.map((v,j)=>typeof v==="string"?Math.ceil(v.length/Math.max(1,(width(j)-(i?1:3))*.82)):1));
      const height=matrix?(i?24:30):Math.min(400,Math.max(i?23:34,lines*16+7));
      return '<row r="'+(i+1)+'" ht="'+height+'" customHeight="1"'+(detail?' outlineLevel="1"':'')+'>'+row.map((v,j)=>{
        const start='<c r="'+col(j+1)+(i+1)+'" s="'+style(v,i,j,row)+'"';
        if(v==null)return start+'/>';
        if(Number.isFinite(v))return start+'><v>'+v+'</v></c>';
        if(typeof v!=="string")throw Error("Invalid cell");
        return start+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
      }).join("")+'</row>';
    }).join("");
    return '<worksheet xmlns="'+main+'"><sheetPr><tabColor rgb="FF'+color+'"/><outlinePr summaryBelow="0"/></sheetPr><dimension ref="A1:'+end+'"/>'+
      '<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="B2" sqref="B2"/></sheetView></sheetViews>'+
      '<sheetFormatPr defaultRowHeight="20" outlineLevelRow="'+(grouped?1:0)+'"/><cols>'+headers.map((_,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+width(j)+'" customWidth="1"/>').join("")+'</cols>'+
      '<sheetData>'+data+'</sheetData>'+(!matrix&&!grouped&&rows.length?'<autoFilter ref="A1:'+end+'"/>':'')+'</worksheet>';
  }
  function xlsx(tabs){
    const type=(path,suffix)=>'<Override PartName="/xl/'+path+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+suffix+'+xml"/>';
    const parts={"_rels/.rels":relations(link(1,"officeDocument","xl/workbook.xml")),"xl/styles.xml":styles()};
    let types=type("workbook.xml","sheet.main")+type("styles.xml","styles"),links=link(tabs.length+1,"styles","styles.xml"),sheets="";
    tabs.forEach((tab,i)=>{
      const id=i+1,path="worksheets/sheet"+id+".xml";
      types+=type(path,"worksheet");links+=link(id,"worksheet",path);
      sheets+='<sheet name="'+xml(tab.name)+'" sheetId="'+id+'" r:id="rId'+id+'"/>';
      parts["xl/"+path]=sheet(tab);
    });
    parts["[Content_Types].xml"]='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+types+'</Types>';
    parts["xl/workbook.xml"]='<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'+sheets+'</sheets></workbook>';
    parts["xl/_rels/workbook.xml.rels"]=relations(links);
    return pack(parts);
  }
  // Shared package primitives for chart-enabled research reports.
  Object.defineProperty(xlsx,"ooxml",{value:Object.freeze({xml,col,pack,main,rel,relations,link})});
  if(typeof module==="object"&&module.exports)module.exports=xlsx;
  else root.NXTSocialWorkbook=xlsx;
})(globalThis);

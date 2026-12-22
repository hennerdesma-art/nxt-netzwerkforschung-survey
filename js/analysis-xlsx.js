/* Offline XLSX report layout. Only fixed chart ranges are formulas.
   Text from computation logs is always stored as an inline string. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const {xml,col,pack,main,rel,relations,link}=(node?require('./analytics-v3-workbook.js'):root.NXTSocialWorkbook).ooxml;
  const drawing='http://schemas.openxmlformats.org/drawingml/2006/';
  const color=['006C70','324E75','BC6626','775188'];
  const finite=Number.isFinite;
  function styles(){
    const fonts=[['203D4B',10],['FFFFFF',15,true],['1A515B',10],['FFFFFF',10,true],['125D54',10,true],['934609',10,true]];
    const fills=['none','gray125','163849','E3F2F1','006B71','FFFFFF','F1F6F8','D8F2E9','FFEDD6'];
    const formats=[[0,0,0],[1,2,0],[2,3,0],[3,4,0],[4,7,0],[5,8,0]];
    for(const n of [0,164,165,166])for(const f of [5,6])formats.push([0,f,n]);
    return '<styleSheet xmlns="'+main+'"><numFmts count="3">'+
      ['0.0000;-0.0000;0.0000','0.000E+00','0.00%'].map((fmt,i)=>'<numFmt numFmtId="'+(164+i)+'" formatCode="'+fmt+'"/>').join('')+
      '</numFmts><fonts count="'+fonts.length+'">'+fonts.map(([c,size,b])=>'<font>'+(b?'<b/>':'')+'<sz val="'+size+'"/><color rgb="FF'+c+'"/><name val="Calibri"/></font>').join('')+
      '</fonts><fills count="'+fills.length+'">'+fills.map((f,i)=>'<fill><patternFill patternType="'+(i<2?f:'solid')+'">'+(i<2?'':'<fgColor rgb="FF'+f+'"/><bgColor indexed="64"/>')+'</patternFill></fill>').join('')+
      '</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
      '<cellXfs count="'+formats.length+'">'+formats.map(([font,fill,fmt])=>'<xf xfId="0" fontId="'+font+'" fillId="'+fill+'" borderId="0" numFmtId="'+fmt+'" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>').join('')+
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  }
  function cell(v,x,y,s){
    const ref='<c r="'+col(x+1)+y+'" s="'+s+'"';
    if(v==null||typeof v==='number'&&!finite(v))return ref+'/>';
    if(finite(v))return ref+'><v>'+v+'</v></c>';
    return ref+' t="inlineStr"><is><t xml:space="preserve">'+xml(String(v).slice(0,32767))+'</t></is></c>';
  }
  function sheet(t,cover,charts){
    const n=t.headers.length,end=col(n),last=t.rows.length+4;
    const w=t.headers.map((h,i)=>t.widths[i]||16);
    const row=(y,h,body)=>'<row r="'+y+'" ht="'+h+'" customHeight="1">'+body+'</row>';
    const header=(y,v,s,h)=>row(y,h,w.map((_,x)=>cell(x?'':v,x,y,s)).join(''));
    const lines=(v,width)=>String(v??'').split('\n').reduce((n,s)=>n+Math.max(1,Math.ceil(s.length/(width*.79))),0);
    const total=w.reduce((x,y)=>x+y,0);
    let data=header(1,t.title,1,Math.max(36,24*lines(t.title,total*.66)))+
      header(2,t.note,2,Math.max(32,16*lines(t.note,total)+8))+row(3,6,'')+
      row(4,36,t.headers.map((h,x)=>cell(h,x,4,3)).join(''));
    data+=t.rows.map((r,i)=>{
      let h=cover?32:22;
      const body=w.map((width,x)=>{
        const v=r[x];
        let s=6+i%2;
        if(finite(v)){
          if(t.pct?.includes(x))s+=6;
          else if((v!==0&&Math.abs(v)<.0001)||Math.abs(v)>1e10)s+=4;
          else if(!Number.isInteger(v))s+=2;
        }else if(v!=null){
          h=Math.max(h,lines(v,width)*15+6);
          if(['Berechnet','Innerhalb','Vorhanden'].includes(v))s=4;
          if(['Fehler','Außerhalb','Teilweise','Abgebrochen','Zeitlimit','Prüfen'].includes(v))s=5;
        }
        return cell(v,x,i+5,s);
      }).join('');
      return row(i+5,Math.min(409,h),body);
    }).join('');
    const pane=cover?'<pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/>':
      '<pane xSplit="1" ySplit="4" topLeftCell="B5" activePane="bottomRight" state="frozen"/>';
    return '<worksheet xmlns="'+main+'" xmlns:r="'+rel+'"><sheetPr><tabColor rgb="FF'+(cover?'15374A':t.accent||'00777B')+'"/><pageSetUpPr fitToPage="1"/></sheetPr>'+
      '<sheetViews><sheetView workbookViewId="0" showGridLines="0" zoomScale="'+(cover?85:90)+'">'+pane+'</sheetView></sheetViews>'+
      '<sheetFormatPr defaultRowHeight="18"/><cols>'+w.map((v,x)=>'<col min="'+(x+1)+'" max="'+(x+1)+'" width="'+v+'" customWidth="1"/>').join('')+'</cols>'+
      '<sheetData>'+data+'</sheetData>'+(!cover&&t.rows.length?'<autoFilter ref="A4:'+end+last+'"/>':'')+
      '<mergeCells count="2"><mergeCell ref="A1:'+end+'1"/><mergeCell ref="A2:'+end+'2"/></mergeCells>'+
      '<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>'+
      (cover&&charts?'<drawing r:id="rId1"/>':'')+'</worksheet>';
  }
  function chart({tab,title,cat,series,start=0,count=tab.rows.length,type='bar',errors}){
    const rows=tab.rows.slice(start,start+count);
    const ref=(x,num)=>{
      const tag=num?'num':'str',key='$'+col(x+1)+'$';
      const range="'"+tab.name+"'!"+key+(5+start)+':'+key+(4+start+rows.length);
      const points=rows.map((r,i)=>((num?!finite(r[x]):r[x]==null)?'':'<c:pt idx="'+i+'"><c:v>'+xml(r[x])+'</c:v></c:pt>')).join('');
      return '<c:'+tag+'Ref><c:f>'+xml(range)+'</c:f><c:'+tag+'Cache>'+(num?'<c:formatCode>General</c:formatCode>':'')+'<c:ptCount val="'+rows.length+'"/>'+points+'</c:'+tag+'Cache></c:'+tag+'Ref>';
    };
    const line=type==='line',horizontal=type==='bar',kind=line?'lineChart':'barChart';
    const fill=i=>'<a:solidFill><a:srgbClr val="'+color[i%4]+'"/></a:solidFill>';
    const intervals=errors?'<c:errBars><c:errDir val="x"/><c:errBarType val="both"/><c:errValType val="cust"/><c:noEndCap val="0"/>'+
      '<c:plus>'+ref(errors[0],true)+'</c:plus><c:minus>'+ref(errors[1],true)+'</c:minus>'+
      '<c:spPr><a:ln w="18000">'+fill(2)+'</a:ln></c:spPr></c:errBars>':'';
    const data=series.map(([x,label],i)=>'<c:ser><c:idx val="'+i+'"/><c:order val="'+i+'"/><c:tx><c:v>'+xml(label)+'</c:v></c:tx>'+
      (line?'<c:spPr><a:ln w="25400">'+fill(i)+'</a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>':
        '<c:spPr>'+fill(i)+'</c:spPr><c:invertIfNegative val="0"/>')+
      intervals+'<c:cat>'+ref(cat,false)+'</c:cat><c:val>'+ref(x,true)+'</c:val></c:ser>').join('');
    const axis=(category,id,cross,pos)=>'<c:'+(category?'catAx':'valAx')+'><c:axId val="'+id+'"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="'+pos+'"/>'+
      (category?'':'<c:majorGridlines><c:spPr><a:ln w="9000"><a:solidFill><a:srgbClr val="E0EAED"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="0"/>')+
      '<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:crossAx val="'+cross+'"/><c:crosses val="autoZero"/>'+
      (category?'<c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="80"/></c:catAx>':'<c:crossBetween val="between"/></c:valAx>');
    return '<c:chartSpace xmlns:c="'+drawing+'chart" xmlns:a="'+drawing+'main" xmlns:r="'+rel+'"><c:lang val="de-DE"/><c:chart>'+
      '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr sz="1200" b="1">'+fill(1)+'</a:rPr><a:t>'+xml(title)+'</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>'+
      '<c:plotArea><c:layout/><c:'+kind+'>'+(line?'<c:grouping val="standard"/>':'<c:barDir val="'+type+'"/><c:grouping val="clustered"/>')+'<c:varyColors val="0"/>'+data+
      (line?'':'<c:gapWidth val="68"/>')+'<c:axId val="1"/><c:axId val="2"/></c:'+kind+'>'+axis(true,1,2,horizontal?'l':'b')+axis(false,2,1,horizontal?'b':'l')+
      '</c:plotArea>'+(series.length>1?'<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>':'')+
      '<c:plotVisOnly val="0"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>';
  }
  function render(tabs,plots){
    const charts=plots.filter(p=>p.tab.rows.slice(p.start||0,(p.start||0)+(p.count??p.tab.rows.length)).some(r=>p.series.some(([x])=>finite(r[x]))));
    const spreadsheet='spreadsheetml.';
    const parts={'_rels/.rels':relations(link(1,'officeDocument','xl/workbook.xml')),'xl/styles.xml':styles()};
    const type=(p,s)=>'<Override PartName="/xl/'+p+'" ContentType="application/vnd.openxmlformats-officedocument.'+s+'+xml"/>';
    let types=type('workbook.xml',spreadsheet+'sheet.main')+type('styles.xml',spreadsheet+'styles');
    let links=link(tabs.length+1,'styles','styles.xml'),sheets='';
    tabs.forEach((t,i)=>{
      const id=i+1,path='worksheets/sheet'+id+'.xml';
      parts['xl/'+path]=sheet(t,i===0,charts.length);
      types+=type(path,spreadsheet+'worksheet');links+=link(id,'worksheet',path);
      sheets+='<sheet name="'+xml(t.name)+'" sheetId="'+id+'" r:id="rId'+id+'"/>';
    });
    if(charts.length){
      const marker=(name,x,y)=>'<xdr:'+name+'><xdr:col>'+x+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+y+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:'+name+'>';
      let anchors='',chartLinks='';
      charts.forEach((p,i)=>{
        const id=i+1,path='charts/chart'+id+'.xml',x=i%2*4,y=tabs[0].rows.length+5+Math.floor(i/2)*15;
        types+=type(path,'drawingml.chart');chartLinks+=link(id,'chart','../'+path);
        parts['xl/'+path]=chart(p);
        anchors+='<xdr:twoCellAnchor editAs="oneCell">'+marker('from',x,y)+marker('to',x+4,y+14)+
          '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="'+(id+1)+'" name="Diagramm '+id+'" descr="'+xml(p.title)+'"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>'+
          '<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="'+drawing+'chart"><c:chart r:id="rId'+id+'"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';
      });
      types+=type('drawings/drawing1.xml','drawing');
      parts['xl/worksheets/_rels/sheet1.xml.rels']=relations(link(1,'drawing','../drawings/drawing1.xml'));
      parts['xl/drawings/drawing1.xml']='<xdr:wsDr xmlns:xdr="'+drawing+'spreadsheetDrawing" xmlns:a="'+drawing+'main" xmlns:c="'+drawing+'chart" xmlns:r="'+rel+'">'+anchors+'</xdr:wsDr>';
      parts['xl/drawings/_rels/drawing1.xml.rels']=relations(chartLinks);
    }
    parts['xl/workbook.xml']='<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'+sheets+'</sheets></workbook>';
    parts['xl/_rels/workbook.xml.rels']=relations(links);
    parts['[Content_Types].xml']='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+types+'</Types>';
    return pack(parts);
  }
  if(node)module.exports=render;else root.NXTAnalysisXLSX=render;
})(globalThis);

// An orthographic turntable. Depth sort the caps, then draw their legends in the top plane.
function render(kind: 0 | 1 | 2 | 3, angle: number) {
  const {sin,cos,PI}=Math, t=angle*PI/180, c=cos(t), s=sin(t);
  const ink='#10112b', green='#29f029', white='#fafbff';
  const q=(n: number)=>Math.round(n*100)/100;
  const ellipse=(x: number, y: number, a: number, b: number, fill: string, attrs='')=>`<ellipse cx="${q(x)}" cy="${q(y)}" rx="${q(a)}" ry="${q(b)}" fill="${fill}" ${attrs}/>`;
  const path=(d: string, fill: string, line=ink,w=1)=>`<path d="${d}" fill="${fill}" stroke="${line}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const poly=(ps: number[][], f: string, l: string, w: number)=>path('M'+ps.map(p=>p.map(q).join(',')).join('L')+'Z',f,l,w);
  if(kind===0) {
    const pt=(x: number, y: number, z: number)=>[x*c-y*s,(x*s+y*c)*.68-z*.74];
    const cells: {depth: number; html: string}[]=[];
    function block(x: number, y: number, w: number, h: number, z: number, d: number, top: string, side: string, edge: string, b: number, label?: string) {
      const face=(i: number, k: number)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>pt(x+(w/2-i)*u,y+(h/2-i)*v,k));
      const base=face(0,z), lid=face(b,z+d);
      let out='';
      [0,1,2,3].forEach(i=>{
        if ([-c,s,c,-s][i]<0) return;
        const j=(i+1)%4;
        out+=poly([base[i],base[j],lid[j],lid[i]],i%2?edge:side,ink,1.1);
      });
      out+=poly(lid,top,ink,1.05);
      if(label) {
        const [u,v]=pt(x,y,z+d);
        out+=`<g transform="matrix(${q(c)} ${q(.68*s)} ${q(-s)} ${q(.68*c)} ${q(u)} ${q(v)})">`;
        if(label==='space') out+=`<rect x="-12" y="-1.5" rx="1" width="24" height="3" fill="#394363"/>`;
        else out+=`<text x="0" y="3.2" font-size="${label.length>1?7.5:10}" text-anchor="middle" font-family="ui-monospace,monospace" font-weight="700" fill="${top==='#535d82'?white:ink}">${label}</text>`;
        out+='</g>';
      }
      return out;
    }
    const rows=[
      ['esc','1','2','3','4','5','6','7','8','9','0','−','=','del:2'],
      ['tab:1.5','Q','W','E','R','T','Y','U','I','O','P','[',']','\\:1.5'],
      ['caps:1.8','A','S','D','F','G','H','J','K','L',';',"'","enter:2.2"],
      ['shift:2.2','Z','X','C','V','B','N','M',',','.','/','↑','end:1.8'],
      ['ctrl:1.25','fn:1.25','alt:1.25','space:6.25','opt','fn','←','↓','→']
    ];
    rows.forEach((keys,r)=>{
      let cursor=-150;
      keys.forEach(k=>{
        const [label,units=1]=k.split(':'), w=Number(units)*20,x=cursor+w/2,y=r*20-40;
        cursor+=w;
        const top=label==='esc'||label==='enter'?green:label==='space'?'#f9f964':label.length>1||'↑←↓→'.includes(label)?'#535d82':r===0?'#b3bfde':'#eff2ff';
        cells.push({depth:x*s+y*c,html:block(x,y,0.96*w,19,0,9,top,top===green?'#079830':'#8995be','#47547d',2,label)});
      });
    });
    return `<g transform="translate(200 111)">`+
      block(0,0,316,116,-17,12,'#7481ad','#454f78','#333859',0)+
      block(0,0,316,116,-5,5,'#262b50','#a9b6dd','#777fa4',.6)+
      cells.sort((a,b)=>a.depth-b.depth).map(k=>k.html).join('')+'</g>';
  }
  if(kind===3) {
    // An upright puck seen from above: black speaker body, blue board edge, frosted lid.
    // The lid and side parts turn with the angle; the silhouette stays put.
    const cx=200, R=92, k=.42, top=86, h=74, band=12;
    const lidPlane=`matrix(${q(c)} ${q(s*k)} ${q(-s)} ${q(c*k)} ${cx} ${top})`;
    let out=ellipse(cx,top+h,R,R*k,'#0d0e1d','stroke="#454f78" stroke-width="1.4"')+
      `<rect x="${cx-R}" y="${top+band}" width="${R*2}" height="${h-band}" fill="#16172b"/>`+
      path(`M${cx-R},${top+band} V${top+h} M${cx+R},${top+band} V${top+h}`,'none','#454f78',1.4)+
      // A soft highlight strip on the body, fixed to the light, not the turn.
      `<rect x="${cx-R*.55}" y="${top+band+6}" width="10" height="${h-band-14}" rx="5" fill="#262b50"/>`+
      `<rect x="${cx-R}" y="${top}" width="${R*2}" height="${band}" fill="#2a3a8c"/>`+
      ellipse(cx,top+band,R,R*k,'#2a3a8c');
    // Side parts on the board edge: USB-C and two switches, shown while they face us.
    [[0,'usb'],[.45,'sw'],[-.5,'sw']].forEach(([a0,kind2])=>{
      const a=t+(a0 as number), front=Math.sin(a+PI/2);
      if(front<=.15) return;
      const x=cx+R*Math.cos(a+PI/2)*.98, y=top+band*.55+R*k*front;
      const w=(kind2==='usb'?24:10)*front;
      out+=`<rect x="${q(x-w/2)}" y="${q(y-3.5)}" width="${q(w)}" height="7" rx="3" fill="${kind2==='usb'?'#c9d1e6':'#e9edf7'}" stroke="${ink}" stroke-width=".8"/>`;
    });
    out+=ellipse(cx,top,R,R*k,'#c8d0e4','stroke="#a9b6dd" stroke-width="1.4"');
    out+=`<g transform="${lidPlane}">`+
      // Board parts seen through the frosted lid.
      `<rect x="-38" y="-22" width="34" height="26" rx="3" fill="#aab4cf"/>`+
      `<rect x="6" y="8" width="26" height="22" rx="3" fill="#b4bdd6"/>`+
      `<rect x="-20" y="18" width="18" height="12" rx="2" fill="#9aa5c4"/>`+
      // Pin header and the microphone window.
      `<rect x="10" y="-62" width="52" height="10" rx="2" fill="#2c3150"/>`+
      [0,1,2,3,4,5,6,7].map(i=>`<rect x="${12+i*6.4}" y="-60" width="3" height="6" fill="#d9b24a"/>`).join('')+
      `<path d="M-14,-46 H6 V-38 H16 V-28 H-14Z" fill="#10112b"/>`+
      `<rect x="-6" y="-42" width="8" height="5" fill="#2a3a8c"/>`+
      // Three brass screws.
      [[-60,-28],[64,8],[-8,66]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="7" fill="#b8962f" stroke="${ink}" stroke-width="1"/><circle cx="${x}" cy="${y}" r="3" fill="#10112b"/>`).join('')+
      '</g>';
    return out;
  }
  if(kind===2) {
    // A round puck turning on its vertical axis: rim band, then whichever face points at us.
    const R=92, d=26, cx=200, cy=120, rx=Math.max(1.5,R*Math.abs(c)), off=d/2*s;
    const buttons=[[140,'#f2c230','#a8801a'],[40,'#3d82e8','#22509a'],[222,'#e5483d','#94271f']].map(([deg,fill,dark])=>{
      const a=(deg as number)*PI/180, x=R*Math.cos(a), y=-R*Math.sin(a);
      // Buttons foreshorten with the turn: k is how wide each one reads from the front.
      const sx=cx+x*c, depth=-x*s, k=Math.min(1,Math.max(.35,Math.abs(Math.sin(a))*Math.abs(c)+Math.abs(Math.cos(a))));
      const html=`<g transform="translate(${q(sx)} ${q(cy+y)}) rotate(${q(-(deg as number)+90)})">`+
        `<rect x="${q(-15*k)}" y="-9" width="${q(30*k)}" height="16" rx="6" fill="${dark}" stroke="${ink}" stroke-width="1.2"/>`+
        `<rect x="${q(-12*k)}" y="-8" width="${q(24*k)}" height="7" rx="3.5" fill="${fill}"/></g>`;
      return {html,depth};
    });
    const behind=buttons.filter(b=>b.depth<0).map(b=>b.html).join(''), front=buttons.filter(b=>b.depth>=0).map(b=>b.html).join('');
    // Silhouette of the cylinder: both end caps plus the band between them.
    let body=ellipse(cx-off,cy,rx,R,'#454f78','stroke="#8995be" stroke-width="1.6"')+
      `<rect x="${q(cx-Math.abs(off))}" y="${cy-R}" width="${q(Math.abs(off)*2)}" height="${R*2}" fill="#454f78"/>`+
      path(`M${q(cx-Math.abs(off))},${cy-R} L${q(cx+Math.abs(off))},${cy-R} M${q(cx-Math.abs(off))},${cy+R} L${q(cx+Math.abs(off))},${cy+R}`,'none','#8995be',1.6);
    const faceX=cx+(c>=0?off:-off);
    let face=ellipse(faceX,cy,rx,R,'#262b50','stroke="#a9b6dd" stroke-width="1.6"');
    const m=`matrix(${q(Math.abs(c))} 0 0 1 ${q(faceX)} ${cy})`;
    if(c>=0) {
      face+=`<g transform="${m}">`+
        `<circle r="${R-7}" fill="#05060f"/><circle r="${R-13}" fill="#2b2f40"/>`+
        `<circle r="${R-13}" fill="none" stroke="#3a3f55" stroke-width="1"/>`+
        `<text y="-52" font-size="15" text-anchor="middle" font-family="ui-monospace,monospace" font-weight="700" fill="${white}" letter-spacing="1">12:34</text>`+
        path('M0,-30 L9,-26 L19,-25 L21,-15 L28,-6 L23,3 L24,13 L15,18 L9,27 L0,24 L-9,27 L-15,18 L-24,13 L-23,3 L-28,-6 L-21,-15 L-19,-25 L-9,-26Z','#4d6bf0','#7f97ff',1.4)+
        `<text y="5" font-size="17" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-weight="700" fill="${white}">M5</text>`+
        `<text y="49" font-size="12" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-weight="700" fill="${white}">Badge</text>`+
        [-18,-12,-6,0,6,12,18].map(x=>`<circle cx="${x}" cy="62" r="${x===-6?2.4:1.4}" fill="${x===-6?white:'#8a90a8'}"/>`).join('')+
        path('M-62,-8 L-70,0 L-62,8','none',white,2.2)+path('M62,-8 L70,0 L62,8','none',white,2.2)+
        '</g>';
    } else {
      face+=`<g transform="${m}">`+
        `<circle r="${R-16}" fill="none" stroke="#454f78" stroke-width="2"/>`+
        [45,135,225,315].map(deg=>`<circle cx="${q(58*Math.cos(deg*PI/180))}" cy="${q(58*Math.sin(deg*PI/180))}" r="3.4" fill="#535d82" stroke="#10112b"/>`).join('')+
        `<text y="5" font-size="16" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-weight="700" fill="#7481ad">M5Stack</text>`+
        '</g>';
    }
    return behind+body+face+front;
  }
  // Each earbud has an outer vent and an acoustic port on the opposite side.
  function bud(side: number) {
    const a=t+side*0.47, u=sin(a), v=cos(a);
    const dx=side*(62*c+18*s), depth=side*(62*s-18*c);
    const scale=1+depth*.0017;
    let html=`<g transform="translate(${q(200+dx)} ${q(82+depth*.36)}) scale(${q(scale)}) rotate(${q(-side*18*c+9*s)})">`;
    const stem=side*13*v-13*u;
    html+=`<g transform="translate(${q(stem)} 5)">`+
      path('M-14 2 H14 V92 Q14 103 0 104 Q-14 103 -14 92Z','#adb9d4','#242945',1.7)+
      path('M-14 12 H13 V87 Q10 96 -3 94 L-12 92Z','#e4eaf8','none')+
      path('M-10 14 H4 V90 Q-4 93 -10 89Z',white,'none')+
      ellipse(0,97,11,4,'#828da8')+ellipse(0,97,6,2,ink)+
      (v>0?ellipse(6*u,47,3.1*v,10,'#b3bbd1'):'')+'</g>';
    html+=ellipse(0,0,38+6*Math.abs(u),39,'#aebbd7','stroke="#272e4f" stroke-width="1.6"')+
      ellipse(-2,-5,36+5*Math.abs(u),33,'#e4eaf7')+
      ellipse(-6,-9,30+5*Math.abs(u),29,white);
    const port=side*u;
    if(port<.6) {
      const x=side*(-31*v), width=Math.max(4,18-18*port);
      html+=`<g transform="translate(${q(x)} -2) rotate(${-side*18})">`+
        ellipse(0,0,width+4,25,'#dbe1f2')+ellipse(-side*3,-2,width+1,24,white)+
        ellipse(-side*5,-1,width*.8,18,'#717b98')+ellipse(-side*6,-1,width*.72,16,ink)+
        ellipse(-side*7,-5,width*.5,10,'#30384d')+'</g>';
    }
    if(v>0) html+=`<g transform="translate(${q(17*u+side*8)} -20) rotate(${side*22})">`+ellipse(0,0,14*v,5.3,ink)+ellipse(-1,-1,11*v,2.3,'#3c435b')+'</g>';
    if(v<0) html+=ellipse(-18*u,8,-6*v,10,ink);
    html+=ellipse(14*u,16,3.5,3.5,ink)+'</g>';
    return {html,depth};
  }
  return [bud(-1),bud(1)].sort((a,b)=>a.depth-b.depth).map(x=>x.html).join('');
}
export function draw(kind: 0 | 1 | 2 | 3, angle: number) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 240">' + render(kind, angle) + '</svg>';
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

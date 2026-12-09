/* ===================================================================
   NACHT-SYSTEM
   Sucht dunkle Flaechen und stattet sie aus:
     ueber 250 px hoch  -> Tiefenfeld mit Formen + Rauchlicht
     80 bis 250 px      -> nur Rauchlicht (fuer Formen zu flach)
     darunter           -> nichts
   Das Aufglimmen startet erst, wenn die Flaeche ins Bild kommt.
   =================================================================== */
(function(){
  'use strict';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var W='#F9F9F9', O='#E85002', L='#F16001';
  function r(a,b){return a+Math.random()*(b-a)}
  function pick(a){return a[Math.floor(Math.random()*a.length)]}

  /* Formenvorrat aus dem bestehenden Hero */
  var FORM={
    kreis:  function(c){return '<circle cx="50" cy="50" r="48" fill="'+c+'"/>'},
    ring:   function(c){return '<circle cx="50" cy="50" r="40" fill="none" stroke="'+c+'" stroke-width="13"/>'},
    ziel:   function(c){return '<circle cx="50" cy="50" r="46" fill="none" stroke="'+c+'" stroke-width="9"/><circle cx="50" cy="50" r="24" fill="'+c+'"/>'},
    quadrat:function(c){return '<rect x="3" y="3" width="94" height="94" fill="'+c+'"/>'},
    rahmen: function(c){return '<rect x="8" y="8" width="84" height="84" fill="none" stroke="'+c+'" stroke-width="13"/>'},
    halb:   function(c){return '<path d="M50 2 A48 48 0 0 1 50 98 Z" fill="'+c+'"/>'},
    viertel:function(c){return '<path d="M4 96 L4 4 A92 92 0 0 1 96 96 Z" fill="'+c+'"/>'},
    bogen:  function(c){return '<path d="M6 94 A88 88 0 0 1 94 6" fill="none" stroke="'+c+'" stroke-width="15"/>'},
    dreieck:function(c){return '<path d="M50 4 L96 94 L4 94 Z" fill="'+c+'"/>'},
    pille:  function(c){return '<rect x="2" y="26" width="96" height="48" rx="24" fill="'+c+'"/>'},
    treppe: function(c){return '<path d="M4 96 L4 64 L36 64 L36 36 L68 36 L68 8 L96 8 L96 96 Z" fill="'+c+'"/>'},
    plus:   function(c){return '<path d="M38 4 h24 v34 h34 v24 h-34 v34 h-24 v-34 h-34 v-24 h34 Z" fill="'+c+'"/>'},
    stern:  function(c){return '<path d="M50 2 L61 39 L98 50 L61 61 L50 98 L39 61 L2 50 L39 39 Z" fill="'+c+'"/>'},
    balken: function(c){return '<rect x="4" y="12" width="92" height="14" fill="'+c+'"/><rect x="4" y="43" width="92" height="14" fill="'+c+'"/><rect x="4" y="74" width="92" height="14" fill="'+c+'"/>'},
    zickzack:function(c){return '<polyline points="2,80 20,20 38,80 56,20 74,80 92,20" fill="none" stroke="'+c+'" stroke-width="12"/>'},
    welle:  function(c){return '<path d="M2 50 C 16 14, 16 86, 32 50 S 56 14, 70 50 S 86 86, 98 50" fill="none" stroke="'+c+'" stroke-width="12"/>'},
    punkte: function(c){var o='',i,j;for(i=0;i<3;i++)for(j=0;j<3;j++)o+='<circle cx="'+(18+j*32)+'" cy="'+(18+i*32)+'" r="10" fill="'+c+'"/>';return o},
    linie:  function(c){return '<rect x="2" y="42" width="96" height="16" fill="'+c+'"/>'},
    gitter: function(c){return '<rect x="4" y="4" width="42" height="42" fill="'+c+'"/><rect x="54" y="54" width="42" height="42" fill="'+c+'"/>'}
  };
  var NAMEN=Object.keys(FORM);
  var EBENEN=[
    {k:'fern',  n:7, gr:[16,27], op:[.065,.105], dauer:[150,240], bahn:[2.5,6], orange:.30, stufe:0, mehr:1},
    {k:'mitte', n:6, gr:[10,17], op:[.095,.145], dauer:[105,175], bahn:[4,9],   orange:.28, stufe:1, mehr:1.4},
    /* 'nah' ist die einzige Ebene, die als Form und nicht als Schleier
       gelesen wird (blur 7px). Auf einer ganzen Unterseite (kraft > 1)
       kommen davon mehr dazu, sonst sieht man dort nur Licht. Der Hero
       der Startseite laeuft mit kraft 1 und bleibt unveraendert. */
    {k:'nah',   n:4, gr:[6,12],  op:[.14,.21],   dauer:[70,130],  bahn:[6,13],  orange:.25, stufe:2, mehr:1.8}
  ];

  var stilBlock=null, zaehler=0;
  function regelnAnhaengen(txt){
    if(!stilBlock){ stilBlock=document.createElement('style'); stilBlock.id='nacht-regeln';
      document.head.appendChild(stilBlock); }
    stilBlock.textContent += '\n' + txt;
  }

  /* Flache Streifen (unter 250 px hoch) brauchen eigene Werte: dort werden
     die Formen an der HOEHE bemessen statt an der Breite, sonst ragen sie
     oben und unten heraus und wirken als Balken statt als Form. */
  /* Werte hoeher als beim Hero: die Deko liegt jetzt hinter dem Inhalt und
     bekommt keine Aufhellung mehr davon geschenkt. Ausserdem ist die
     Flaeche flach, die Formen haben also wenig Platz zum Wirken. */
  var EBENEN_FLACH=[
    {k:'fern',  n:5, gr:[55,95], op:[.10,.16], dauer:[150,240], bahn:[2,5], orange:.32, stufe:0},
    {k:'nah',   n:3, gr:[28,52], op:[.17,.23], dauer:[80,140],  bahn:[5,10], orange:.28, stufe:1}
  ];

  function baueFeld(feld, flach, dichte, farbe, kraft){
    var regeln=[];
    dichte = dichte || 1;
    /* Markenfarbe der gezeigten Arbeit. Ohne Angabe das Hausorange. */
    var FO = farbe || O, FL = farbe || L;
    /* kraft hebt Deckkraft und Farbanteil der Formen an. Auf einer ganzen
       Unterseite liegen die Formen hinter viel leerer schwarzer Flaeche und
       unter dem Rauchlicht - mit den Hero-Werten verschwinden sie dort.
       Der Hero selbst laeuft weiter mit kraft = 1. */
    kraft = kraft || 1;
    (flach ? EBENEN_FLACH : EBENEN).forEach(function(E){
      var lage=document.createElement('div');
      lage.className='lage '+E.k+(flach?' flach':'');
      var anzahl=Math.round(E.n*dichte*(kraft>1 ? (E.mehr||1) : 1));
      for(var i=0;i<anzahl;i++){
        var name=pick(NAMEN), gr=r(E.gr[0],E.gr[1]);
        var farbe=Math.random()<Math.min(E.orange*kraft,.6) ? (Math.random()<.4?FL:FO) : W;
        var endOp=Math.min(r(E.op[0],E.op[1])*kraft, .40);

        var huelle=document.createElement('s');   /* macht den Eingang */
        if(flach){
          huelle.style.height=gr+'%'; huelle.style.aspectRatio='1';
          huelle.style.left=r(-4,96)+'%'; huelle.style.top=r(-28,54)+'%';
        } else {
          huelle.style.width=gr+'%'; huelle.style.aspectRatio='1';
          huelle.style.left=r(-8,88)+'%'; huelle.style.top=r(-10,86)+'%';
        }
        var kern=document.createElement('u');     /* macht die Umlaufbahn */
        kern.innerHTML='<svg viewBox="0 0 100 100" aria-hidden="true">'+FORM[name](farbe)+'</svg>';

        /* Umlaufbahn: Ellipse in acht Schritten, geschlossen (kein Sprung) */
        var did='nb'+(zaehler++), rx=r(E.bahn[0],E.bahn[1]), ry=rx*r(.45,.85),
            kipp=r(0,360)*Math.PI/180, dreh=r(-10,10), dd=r(E.dauer[0],E.dauer[1]);
        var schritte=[];
        for(var p=0;p<=8;p++){
          var w=(p/8)*Math.PI*2, ex=Math.cos(w)*rx, ey=Math.sin(w)*ry;
          schritte.push((p*12.5).toFixed(1)+'%{transform:translate3d('+
            (ex*Math.cos(kipp)-ey*Math.sin(kipp)).toFixed(2)+'%,'+
            (ex*Math.sin(kipp)+ey*Math.cos(kipp)).toFixed(2)+'%,0) rotate('+
            (dreh*Math.sin(w)).toFixed(2)+'deg)}');
        }
        regeln.push('@keyframes '+did+'{'+schritte.join('')+'}');
        kern.style.animation=did+' '+dd.toFixed(0)+'s linear infinite'+(Math.random()<.5?' reverse':'');
        kern.style.animationDelay='-'+r(0,dd).toFixed(0)+'s';

        /* Eingang: Aufglimmen, gestaffelt von hinten nach vorne */
        var eid='ne'+(zaehler++), verz=(E.stufe*0.16 + (i%E.n)*0.07).toFixed(2);
        regeln.push('@keyframes '+eid+'{0%{opacity:0;transform:scale(.88)}'+
          '45%{opacity:'+(endOp*2.3).toFixed(3)+';transform:scale(1.04)}'+
          '100%{opacity:'+endOp.toFixed(3)+';transform:scale(1)}}');
        huelle.style.animation=eid+' 1.7s cubic-bezier(.3,.7,.2,1) '+verz+'s both';

        huelle.appendChild(kern); lage.appendChild(huelle);
      }
      feld.appendChild(lage);
    });
    regelnAnhaengen(regeln.join('\n'));
  }

  function rauch(baender, index){
    var d=document.createElement('div');
    d.className='rauch'; d.setAttribute('aria-hidden','true');
    d.innerHTML='<i class="a"></i><i class="b"></i><i class="c"></i>';
    if(baender>1){
      /* Ein Band pro Bildschirmhoehe. inset:-25% liefert links/rechts,
         oben/unten wird hier gesetzt - sonst haengt alles Licht im Kopf
         einer 3000 px hohen Flaeche. */
      d.style.top=(index*100/baender)+'%';
      d.style.height=(100/baender)+'%';
      d.style.bottom='auto';
    }
    return d;
  }

  /* --- dunkle Flaechen finden --- */
  function istDunkel(el){
    var bg=getComputedStyle(el).backgroundColor;
    var m=bg.match(/[\d.]+/g); if(!m) return false;
    if(m.length>3 && parseFloat(m[3])<0.9) return false;      /* durchsichtig */
    return (+m[0]*.299 + +m[1]*.587 + +m[2]*.114) < 70;
  }

  var KANDIDATEN='[data-nacht], section, header.site-header, .band, .works-foot, .contact, .cs-dark';
  var wirte=[];

  document.querySelectorAll(KANDIDATEN).forEach(function(el){
    if(el.closest('.nacht-wirt')) return;                      /* nicht verschachteln */
    if(!istDunkel(el)) return;
    var h=el.getBoundingClientRect().height;
    if(el.closest('header, .site-header, nav')) return;         /* Menue bleibt frei */
    if(h < 80) return;                                         /* Chips und Kleinkram: nichts */
    if(el.hasAttribute('data-nacht-aus')) return;

    el.classList.add('nacht-wirt','nacht-ruht');
    var schirm=Math.max(window.innerHeight,600);
    var dichte=Math.min(9, Math.max(1, Math.round(h/schirm)));
    el.setAttribute('data-dichte', dichte);
    if(h >= 110){
      var feld=document.createElement('div');
      feld.className='feld'; feld.setAttribute('aria-hidden','true');
      el.insertBefore(feld, el.firstChild);
      var nach=feld;
      for(var bi=0; bi<dichte; bi++){
        var rb=rauch(dichte, bi);
        el.insertBefore(rb, nach.nextSibling); nach=rb;
      }
      var wand=document.createElement('div');
      wand.className='wand'; wand.setAttribute('aria-hidden','true');
      el.insertBefore(wand, nach.nextSibling);
      el.setAttribute('data-feld-offen','1');
      if(h < 250) el.setAttribute('data-flach','1');           /* flacher Streifen */
    } else {
      el.insertBefore(rauch(1,0), el.firstChild);              /* nur Licht */
    }
    wirte.push(el);
  });

  /* --- erst beim Hineinscrollen aufglimmen, ausserhalb pausieren --- */
  if('IntersectionObserver' in window){
    var beob=new IntersectionObserver(function(eintraege){
      eintraege.forEach(function(e){
        if(e.isIntersecting){
          e.target.classList.remove('nacht-ruht');
          if(e.target.getAttribute('data-feld-offen')==='1'){
            e.target.removeAttribute('data-feld-offen');
            baueFeld(e.target.querySelector('.feld'), e.target.hasAttribute('data-flach'), +e.target.getAttribute('data-dichte')||1, e.target.getAttribute('data-nacht-farbe'), +e.target.getAttribute('data-nacht-kraft')||1);
          }
        } else {
          e.target.classList.add('nacht-ruht');
        }
      });
    },{rootMargin:'0px 0px -10% 0px', threshold:0});
    /* Schwelle 0: jeder sichtbare Pixel loest aus. Eine Prozentschwelle
       waere bei sehr hohen Flaechen auf kleinen Schirmen nie erreicht. */
    wirte.forEach(function(w){ beob.observe(w); });
  } else {
    wirte.forEach(function(w){
      w.classList.remove('nacht-ruht');
      var f=w.querySelector('.feld'); if(f) baueFeld(f, w.hasAttribute('data-flach'), +w.getAttribute('data-dichte')||1, w.getAttribute('data-nacht-farbe'), +w.getAttribute('data-nacht-kraft')||1);
    });
  }
})();

/* ===================================================================
   AUFTRITT BEIM SCROLLEN
   Inhalte der Unterseiten erscheinen gestaffelt, sobald ihr Abschnitt
   ins Bild kommt. Der Zaehler laeuft pro Abschnitt neu, damit die
   Verzoegerung nicht ueber die ganze Seite aufaddiert.
   Sicherung: ohne IntersectionObserver oder bei reduzierter Bewegung
   wird gar nichts versteckt, und ein Zeitlimit deckt alles auf, falls
   ein Beobachter nicht ausloest - unsichtbarer Inhalt waere schlimmer
   als keine Animation.
   =================================================================== */
(function(){
  var seite = document.querySelector('.seite');
  if(!seite) return;
  if(!('IntersectionObserver' in window)) return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var ZIELE = '.flow__label, figure, .em-logos > *, .em-sw li, .guards li, .a-box,'
            + ' .chatdemo, .yt, .va, .deck, .cs-block, .cs-facts dt, .cs-facts dd,'
            + ' .cs-foot__hook, .weiter, .em-wrap, .sp-shot, .cwin';
  var gruppen = [].slice.call(seite.querySelectorAll('.cs-facts, .flowsec, .cs-body, .cs-foot'));
  if(!gruppen.length) return;

  gruppen.forEach(function(gr){
    var teile = [].slice.call(gr.querySelectorAll(ZIELE)).filter(function(el){
      return !el.closest('.feld') && !el.closest('.rauch') && el.offsetParent !== null;
    });
    /* Verschachtelte Treffer raus: nur das jeweils aeusserste Element */
    teile = teile.filter(function(el){
      return !teile.some(function(a){ return a !== el && a.contains(el) });
    });
    if(!teile.length) teile = [gr];
    teile.forEach(function(el,i){
      el.classList.add('auf');
      el.style.transitionDelay = Math.min(i*70, 420) + 'ms';
    });
    var ab = new IntersectionObserver(function(es){
      if(!es[0].isIntersecting) return;
      ab.disconnect();
      teile.forEach(function(el){ el.classList.add('auf--da') });
    }, {threshold:0, rootMargin:'0px 0px -12% 0px'});
    ab.observe(gr);
  });

  /* Zeitlimit: was nach 2,5 Sekunden noch versteckt ist, wird aufgedeckt.
     Auf dem AV-Bot loesten zwei Beobachter nicht aus - unsichtbarer
     Inhalt waere schlimmer als eine fehlende Animation. */
  setTimeout(function(){
    [].slice.call(document.querySelectorAll('.auf:not(.auf--da)')).forEach(function(el){
      el.classList.add('auf--da');
    });
  }, 2500);
})();

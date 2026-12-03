/* Revisión del diario por familias. Lógica.
   Pinta las preguntas, guarda un borrador en el dispositivo y envía las respuestas
   al script de la hoja de Google indicado en config.js. No comparte nada con el diario. */
(() => {
  'use strict';

  const CFG = window.EVALUACION_CONFIG || {};
  const ENDPOINT = typeof CFG.endpoint === 'string' ? CFG.endpoint.trim() : '';
  const K_BORRADOR = 'evaluacion-diario-borrador';
  const K_ACCESO = 'evaluacion-diario-acceso';
  const K_ENVIADO = 'evaluacion-diario-enviado';
  const MAX = 3000;
  const SINO3 = ['sí', 'no', 'en parte'];
  const MOVILES = ['iPhone', 'Android', 'Otro'];
  const RECUERDA = 'Sin nombres, edad ni diagnóstico.';

  /* Las mismas 22 preguntas, con el mismo texto, que la hoja para las familias. */
  const BLOQUES = [
    { titulo: 'La necesidad', preguntas: [
      { id: 'p01', tipo: 'sino3', texto: '¿Le ha pasado no saber explicar al equipo cómo ha estado su hijo o hija en los últimos días?' },
      { id: 'p02', tipo: 'texto', texto: '¿Cómo lo apunta o lo recuerda ahora?' },
      { id: 'p03', tipo: 'texto', texto: '¿Qué le gustaría poder enseñar al equipo que hoy no consigue transmitir?' }
    ] },
    { titulo: 'Las palabras', preguntas: [
      { id: 'p04', tipo: 'texto', texto: 'El diario usa «tranquilo», «intranquilo» e «irritable», y separa despierto de dormido. ¿Describen bien lo que usted ve? ¿Qué palabras usaría usted?' },
      { id: 'p05', tipo: 'sino3', texto: '¿Ha entendido los colores y las letras de cada hora?' },
      { id: 'p06', tipo: 'texto', texto: 'El dolor se apunta como leve, moderado o intenso, según su impresión. ¿Le resulta fácil decidirlo?' },
      { id: 'p07', tipo: 'texto', texto: 'Las crisis se apuntan como convulsivas o distónicas. ¿Las reconoce con esos nombres?' }
    ] },
    { titulo: 'El uso', preguntas: [
      { id: 'p08', tipo: 'texto', texto: '¿Ha sabido empezar sin ayuda? ¿Dónde se ha atascado?' },
      { id: 'p09', tipo: 'texto', texto: '¿Ha encontrado el «marcado rápido» para apuntar varias horas seguidas? ¿Lo ha entendido?' },
      { id: 'p10', tipo: 'texto', texto: '¿Ha encontrado la casilla «Rescate administrado»? ¿Dónde esperaba verla?' },
      { id: 'p11', tipo: 'texto', texto: '¿Ha pulsado «Añadir detalles»? ¿Le parece mucho o poco lo que pide?' },
      { id: 'p12', tipo: 'texto', texto: '¿Se entiende el informe? ¿Se lo enseñaría a su equipo tal como sale?' },
      { id: 'p13', tipo: 'movil', texto: '¿Con qué móvil lo ha probado?' }
    ] },
    { titulo: 'El día a día', preguntas: [
      { id: 'p14', tipo: 'texto', texto: '¿Se ve apuntándolo una semana seguida? ¿Y más tiempo? ¿Qué se lo impediría?' },
      { id: 'p15', tipo: 'texto', texto: '¿Quién más cuida de su hijo o hija y tendría que poder apuntar (pareja, abuelos, cuidadores de noche, colegio)? ¿Podrían hacerlo con este diario?' },
      { id: 'p16', tipo: 'texto', texto: '¿A qué familias cree que les costaría usarlo (poco manejo del móvil, otro idioma, otra razón)? ¿Qué les ayudaría?' }
    ] },
    { titulo: 'Lo que falta, lo que sobra y lo que preocupa', preguntas: [
      { id: 'p17', tipo: 'texto', texto: '¿Qué echa en falta?' },
      { id: 'p18', tipo: 'texto', texto: '¿Qué quitaría?' },
      { id: 'p19', tipo: 'texto', texto: '¿Hay algo que le preocupe o le incomode (la privacidad, estar más pendiente, otra cosa)?' },
      { id: 'p20', tipo: 'texto', texto: 'Si solo pudiéramos cambiar una cosa, ¿cuál sería?' },
      { id: 'p21', tipo: 'texto', texto: '¿Qué no deberíamos tocar?' },
      { id: 'p22', tipo: 'sino3texto', texto: '¿Se lo recomendaría a otra familia?', sub: '¿Por qué?' }
    ] }
  ];

  const PERMISOS = [
    { id: 'mejorar', texto: 'Acepto que mis comentarios se usen para mejorar el diario, sin mi nombre ni datos que permitan identificar a mi familia.' },
    { id: 'contar', texto: 'Acepto que se cuente, también sin nombres, cómo hemos participado las familias cuando el diario se presente a otros profesionales o a una convocatoria.' },
    { id: 'devolver', texto: 'Quiero que me cuenten qué ha cambiado en el diario a partir de los comentarios de las familias.' }
  ];

  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* El almacenamiento puede faltar (ventana privada): la página funciona igual sin él. */
  const lee = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const guarda = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  /* Código y clave llegan detrás de la almohadilla del enlace personal: esa parte no viaja al servidor de la página. */
  function leeAcceso() {
    const m = /^#(F(?:0[1-9]|10))-([A-Za-z0-9]{8,64})$/.exec(location.hash || '');
    if (m) { const a = { codigo: m[1], clave: m[2] }; guarda(K_ACCESO, a); return a; }
    const a = lee(K_ACCESO);
    return a && typeof a.codigo === 'string' && typeof a.clave === 'string' ? a : null;
  }
  let acceso = leeAcceso();

  const radios = (nombre, valores) => `<div class="opciones">${valores.map(v =>
    `<label class="opcion"><input type="radio" name="${nombre}" value="${esc(v)}"><span>${esc(v.charAt(0).toUpperCase() + v.slice(1))}</span></label>`).join('')}</div>`;
  const area = (id, etiqueta) => `<textarea id="${id}" name="${id}" maxlength="${MAX}" rows="3" autocomplete="off"${etiqueta ? ` aria-label="${esc(etiqueta)}"` : ''}></textarea><p class="recuerda">${RECUERDA}</p>`;

  function pinta() {
    let n = 0;
    $('bloques').innerHTML = BLOQUES.map((b, i) => `<section class="card" aria-labelledby="t-b${i}"><h2 id="t-b${i}">${esc(b.titulo)}</h2>${b.preguntas.map(p => {
      n += 1;
      const enun = `<span class="num">${n}.</span> ${esc(p.texto)}`;
      if (p.tipo === 'texto') return `<div class="preg"><label class="enun" for="${p.id}">${enun}</label>${area(p.id)}</div>`;
      if (p.tipo === 'sino3') return `<fieldset class="preg"><legend>${enun}</legend>${radios(p.id, SINO3)}</fieldset>`;
      if (p.tipo === 'movil') return `<fieldset class="preg"><legend>${enun}</legend>${radios(p.id, MOVILES)}</fieldset>`;
      return `<fieldset class="preg"><legend>${enun}</legend>${radios(p.id, SINO3)}<label class="sub-enun" for="${p.id}_porque">${esc(p.sub)}</label>${area(p.id + '_porque')}</fieldset>`;
    }).join('')}</section>`).join('');
    $('permisos').innerHTML = PERMISOS.map(p => `<fieldset class="preg"><legend>${esc(p.texto)}</legend>${radios('perm_' + p.id, ['sí', 'no'])}</fieldset>`).join('');
  }

  const marcado = nombre => { const el = document.querySelector(`input[name="${nombre}"]:checked`); return el ? el.value : ''; };
  const marca = (nombre, valor) => { document.querySelectorAll(`input[name="${nombre}"]`).forEach(el => { el.checked = el.value === valor; }); };

  function recoge() {
    const respuestas = {};
    BLOQUES.forEach(b => b.preguntas.forEach(p => {
      if (p.tipo === 'texto') respuestas[p.id] = $(p.id).value.trim().slice(0, MAX);
      else {
        respuestas[p.id] = marcado(p.id);
        if (p.tipo === 'sino3texto') respuestas[p.id + '_porque'] = $(p.id + '_porque').value.trim().slice(0, MAX);
      }
    }));
    const permisos = {};
    PERMISOS.forEach(p => { permisos[p.id] = marcado('perm_' + p.id); });
    return { respuestas, permisos };
  }

  function rellena(d) {
    if (!d || typeof d !== 'object') return;
    const r = d.respuestas || {}, pm = d.permisos || {};
    BLOQUES.forEach(b => b.preguntas.forEach(p => {
      if (p.tipo === 'texto') { if (typeof r[p.id] === 'string') $(p.id).value = r[p.id]; }
      else {
        if (typeof r[p.id] === 'string') marca(p.id, r[p.id]);
        if (p.tipo === 'sino3texto' && typeof r[p.id + '_porque'] === 'string') $(p.id + '_porque').value = r[p.id + '_porque'];
      }
    }));
    PERMISOS.forEach(p => { if (typeof pm[p.id] === 'string') marca('perm_' + p.id, pm[p.id]); });
  }

  const hora = d => d.toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const setMsg = (txt, clase) => { const m = $('msg'); m.textContent = txt; m.className = 'msg' + (clase ? ' ' + clase : ''); };

  let pendiente = null;
  function guardaBorrador() {
    clearTimeout(pendiente);
    pendiente = setTimeout(() => {
      const ok = guarda(K_BORRADOR, recoge());
      $('guardado').textContent = ok
        ? `Borrador guardado en este dispositivo a las ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}.`
        : 'Este navegador no deja guardar el borrador: no cierre la página hasta enviar.';
    }, 400);
  }

  function pintaAcceso() {
    const el = $('acceso');
    if (acceso) { el.textContent = `Su código de familia es ${acceso.codigo}.`; el.className = 'estado'; }
    else { el.textContent = 'Falta su código de familia. Abra esta página con el enlace personal que le han enviado; sin él no se pueden enviar las respuestas.'; el.className = 'estado falta'; }
  }

  function muestraHecho(fecha) {
    $('hecho-txt').textContent = `Sus respuestas se enviaron el ${hora(new Date(fecha))}.`;
    $('form').hidden = true;
    $('hecho').hidden = false;
  }

  async function envia(ev) {
    ev.preventDefault();
    const datos = recoge();
    guarda(K_BORRADOR, datos);
    if (!acceso) { setMsg('Falta su código de familia. Abra esta página con el enlace personal que le han enviado.', 'err'); return; }
    if (PERMISOS.some(p => !datos.permisos[p.id])) { setMsg('Antes de enviar, responda sí o no a las tres frases del apartado «Su permiso».', 'err'); return; }
    if (!Object.values(datos.respuestas).some(v => v)) { setMsg('Todavía no ha contestado a ninguna pregunta.', 'err'); return; }
    if (!ENDPOINT) { setMsg('El envío todavía no está activado. Sus respuestas siguen guardadas en este dispositivo: vuelva a intentarlo cuando se lo indiquen.', 'err'); return; }

    const boton = $('enviar');
    boton.disabled = true;
    setMsg('Enviando sus respuestas.', '');
    let enviado = false, motivo = '';
    try {
      /* Texto plano: es una petición simple y no necesita comprobación previa, que el script de Google no atiende. */
      const r = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ v: 1, codigo: acceso.codigo, clave: acceso.clave, respuestas: datos.respuestas, permisos: datos.permisos }),
        redirect: 'follow', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store'
      });
      let j = null;
      try { j = JSON.parse(await r.text()); } catch (e) { j = null; }
      /* Solo cuenta como enviado un «ok» expreso: el script responde con una página, y no con datos, cuando falla. */
      if (r.ok && j && j.ok === true) enviado = true;
      else motivo = j && typeof j.error === 'string' ? j.error : 'respuesta';
    } catch (e) { motivo = 'conexion'; }
    boton.disabled = false;

    if (enviado) {
      const fecha = new Date().toISOString();
      guarda(K_ENVIADO, { fecha });
      setMsg('', '');
      muestraHecho(fecha);
      $('hecho').focus();
      return;
    }
    const textos = {
      acceso: 'El enlace personal no es válido. Compruebe que ha abierto el enlace completo que le enviaron.',
      limite: 'Ya se han recibido muchos envíos con su código. Avise a quien le envió el enlace.',
      conexion: 'No se ha podido conectar. Compruebe la conexión y pulse otra vez «Enviar respuestas».'
    };
    setMsg((textos[motivo] || 'No se han podido enviar las respuestas. Pulse otra vez «Enviar respuestas» dentro de un rato.') + ' Sus respuestas siguen guardadas en este dispositivo.', 'err');
  }

  pinta();
  pintaAcceso();
  rellena(lee(K_BORRADOR));
  $('form').addEventListener('input', guardaBorrador);
  $('form').addEventListener('change', guardaBorrador);
  $('form').addEventListener('submit', envia);
  /* Si el enlace personal se pega con la página ya abierta, solo cambia la parte de la almohadilla y no se recarga. */
  window.addEventListener('hashchange', () => { acceso = leeAcceso(); pintaAcceso(); });
  $('cambiar').addEventListener('click', () => { $('hecho').hidden = true; $('form').hidden = false; setMsg('', ''); });
  const ya = lee(K_ENVIADO);
  if (ya && ya.fecha && !isNaN(Date.parse(ya.fecha))) muestraHecho(ya.fecha);
})();

(function () {
  'use strict';

  var WHATSAPP_NEGOCIO = '5493562453598'; // 549 + característica + número, sin 0 ni 15

  // Contenido del panel de cada servicio.
  var SERVICE_INFO = {
    diagnostico: {
      color: '#2F6F76',
      title: 'Diagnóstico',
      text: 'Antes de tocar nada, revisamos el equipo y te contamos qué tiene. Así sabés qué esperar antes de decidir si seguís con la reparación.',
      items: ['Evaluación sin compromiso', 'Presupuesto antes de intervenir el equipo', 'Consultar disponibilidad y condiciones']
    },
    reparacion: {
      color: '#B0432B',
      title: 'Reparación',
      text: 'Solucionamos la falla con los repuestos que el equipo necesite, acordes a la marca y el modelo.',
      items: ['Repuestos según marca y modelo', 'Consultar disponibilidad y condiciones', 'Consultar disponibilidad y condiciones']
    },
    inspeccion: {
      color: '#5C7A3D',
      title: 'Inspección técnica',
      text: 'Un chequeo completo del equipo para saber si sigue en condiciones de uso, antes de que la falla aparezca.',
      items: ['Revisión de los componentes principales', 'Informe con el estado del equipo', 'Consultar disponibilidad y condiciones']
    },
    mantenimiento: {
      color: '#C98A3E',
      title: 'Mantenimiento',
      text: 'Limpieza y ajustes preventivos para que la falla no vuelva y el equipo rinda como el primer día.',
      items: ['Limpieza interna y externa', 'Ajustes preventivos', 'Consultar disponibilidad y condiciones']
    }
  };

  // Las reglas de validación viven en /js/validaciones-servicio.js (compartidas con la vista de administración).

  // Campos de cada paso (ids del HTML). El tipo de atención (los checkboxes) también es obligatorio en el paso 1.
  // Si marca y modelo tienen que ser opcionales, dejá CAMPOS_PASO_1 = [].
  var CAMPOS_PASO_1 = ['marca', 'modelo'];
  var CAMPOS_PASO_2 = ['nombre', 'numero', 'dni', 'email', 'localidad'];
  var CAMPOS = CAMPOS_PASO_1.concat(CAMPOS_PASO_2);
  var REGLA_DE = { nombre: 'nombreCompleto', numero: 'numeroCompleto' };


  document.addEventListener('DOMContentLoaded', init);

  function init() {
    // Busca cada elemento una sola vez y lo recuerda (antes se buscaba de nuevo en cada tecla o clic).
    var cacheEl = {};
    function byId(id) {
      return cacheEl[id] || (cacheEl[id] = document.getElementById(id));
    }

    var form = byId('serviceForm');
    var confirmBox = byId('confirm');
    var formSection = byId('form-section');
    var openFormBtn = byId('openForm');
    var closeFormBtn = byId('closeForm');
    var resetBtn = byId('resetForm');
    var submitBtn = form ? form.querySelector('button[type="submit"]') : null;
    var submitError = byId('serviceSubmitError');
    var envioEnCurso = false;
    var cards = document.querySelectorAll('.service-card[data-service]');
    var panel = byId('servicePanel');
    var panelIcon = byId('servicePanelIcon');
    var panelTitle = byId('servicePanelTitle');
    var panelText = byId('servicePanelText');
    var panelList = byId('servicePanelList');

    // Si falta algo del HTML, cortamos acá en vez de tirar un error en consola.
    if (!form || !confirmBox || !formSection) return;

    var V = window.ValidacionesServicio;
    if (!V) {
      console.error('Falta cargar /js/validaciones-servicio.js antes de servicios.js');
      return;
    }

    /* ---------- Helpers ---------- */

    function valor(id) {
      var campo = byId(id);
      return campo ? campo.value.trim() : '';
    }

    function texto(id, contenido) {
      var nodo = byId(id);
      if (nodo) nodo.textContent = contenido;
    }

    function esTactil() {
      return window.matchMedia('(hover: none)').matches;
    }

    /* ---------- Modal del formulario ---------- */

    function volverAlFormulario() {
      form.hidden = false;
      confirmBox.hidden = true;
      mostrarPaso(1);
    }
    function abrirFormulario() {
      // Si quedó la confirmación de un envío anterior, arrancamos de cero.
      if (!confirmBox.hidden) {
        form.reset();
        limpiarTodosLosErrores();
        volverAlFormulario();
      }
      formSection.hidden = false;
      formSection.classList.add('modal-open');
      document.addEventListener('keydown', cerrarConEscape);
      formSection.scrollTop = 0;
      document.body.style.overflow = 'hidden';
      if (openFormBtn) openFormBtn.setAttribute('aria-expanded', 'true');
      var primero = byId('marca');
      if (primero && !esTactil()) primero.focus({ preventScroll: true });
    }

    function cerrarFormulario() {
      formSection.hidden = true;
      formSection.classList.remove('modal-open');
      document.removeEventListener('keydown', cerrarConEscape);
      document.body.style.overflow = '';
      if (openFormBtn) {
        openFormBtn.setAttribute('aria-expanded', 'false');
        openFormBtn.focus();
      }
    }

    if (openFormBtn) openFormBtn.addEventListener('click', abrirFormulario);
    if (closeFormBtn) closeFormBtn.addEventListener('click', cerrarFormulario);

    // Click en el fondo oscuro (fuera del cuadro del formulario) cierra el modal.
    formSection.addEventListener('click', function (e) {
      if (e.target === formSection) cerrarFormulario();
    });

    function cerrarConEscape(e) {
      if (e.key === 'Escape') cerrarFormulario();
    }

    /* ---------- Errores por campo ---------- */

    function errorDe(input) {
      var span = byId(input.id + 'Error');
      if (!span) {
        span = document.createElement('span');
        span.className = 'field-error';
        span.id = input.id + 'Error';
        span.hidden = true;
        input.insertAdjacentElement('afterend', span);
        input.setAttribute('aria-describedby', span.id);
      }
      return span;
    }

    function mostrarError(input, mensaje) {
      var span = errorDe(input);
      input.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');
      span.textContent = mensaje;
      span.hidden = false;
    }

    function limpiarError(input) {
      var span = byId(input.id + 'Error');
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
      if (span) {
        span.textContent = '';
        span.hidden = true;
      }
    }

    function limpiarTodosLosErrores() {
      CAMPOS.forEach(function (id) {
        var input = byId(id);
        if (input) limpiarError(input);
      });
      mostrarErrorTipo('');
    }

    var tipoError = byId('tipoAtencionError');

    function mostrarErrorTipo(mensaje) {
      if (!tipoError) return;
      tipoError.textContent = mensaje;
      tipoError.hidden = !mensaje;
    }

    function hayTipoElegido() {
      return !!((byId('arreglo') || {}).checked ||
                (byId('inspeccion') || {}).checked);
    }

    /* ---------- Validación por paso ---------- */

    // "revisar" pinta los errores de un paso y devuelve el primer campo con problema (o null si está todo bien).
    // No hace focus acá: el paso puede estar oculto (display:none) y el focus no funcionaría.
    function revisarPaso1() {
      var primerInvalido = null;

      CAMPOS_PASO_1.forEach(function (id) {
        var input = byId(id);
        if (!input) return;

        var mensaje = V.validarCampo(id, input.value);
        if (mensaje) {
          mostrarError(input, mensaje);
          if (!primerInvalido) primerInvalido = input;
        } else {
          limpiarError(input);
        }
      });

      if (!hayTipoElegido()) {
        mostrarErrorTipo('Elegí al menos un tipo de atención.');
        if (!primerInvalido) primerInvalido = byId('arreglo');
      } else {
        mostrarErrorTipo('');
      }

      return primerInvalido;
    }

    function revisarPaso2() {
      var primerInvalido = null;

      CAMPOS_PASO_2.forEach(function (id) {
        var input = byId(id);
        if (!input) return;

        var mensaje = V.validarCampo(REGLA_DE[id] || id, input.value);
        if (mensaje) {
          mostrarError(input, mensaje);
          if (!primerInvalido) primerInvalido = input;
        } else {
          limpiarError(input);
        }
      });

      return primerInvalido;
    }

    // Para "Siguiente" y para Enter en el paso 1: revisa solo el paso 1 y enfoca el error.
    function validarPaso1() {
      var invalido = revisarPaso1();

      if (invalido) {
        invalido.focus();
        return false;
      } else {
        return true;
      }
    }

    // Para el envío final: revisa los dos pasos, en orden.
    // Si falla el paso 1 te devuelve al paso 1; si falla el 2 te deja en el 2.
    function validarTodo() {
      var fallaPaso1 = revisarPaso1();
      if (fallaPaso1) {
        mostrarPaso(1);      // primero se muestra el paso...
        fallaPaso1.focus();  // ...y recién después se enfoca (si estuviera oculto, el focus no funciona)
        return false;
      }

      var fallaPaso2 = revisarPaso2();
      if (fallaPaso2) {
        mostrarPaso(2);
        fallaPaso2.focus();
        return false;
      }

      return true;
    }

    // Al escribir (o elegir una marca) se borra el error de ese campo.
    CAMPOS.forEach(function (id) {
      var input = byId(id);
      if (!input) return;
      input.addEventListener('input', function () { limpiarError(input); });
    });

    CAMPOS_PASO_1.forEach(function (id) {
      var input = byId(id);
      if (input) input.addEventListener('change', function () { limpiarError(input); });
    });

    // Al salir del campo avisamos solo si lo completó mal (lo obligatorio se avisa al avanzar o enviar).
    CAMPOS_PASO_2.forEach(function (id) {
      var input = byId(id);
      if (!input) return;

      input.addEventListener('blur', function () {
        if (!input.value.trim()) return;
        var mensaje = V.validarCampo(REGLA_DE[id] || id, input.value);
        if (mensaje) mostrarError(input, mensaje);
      });
    });

    // Mantenimiento e Inspección son excluyentes: al marcar uno se desmarca el otro.
    ['arreglo', 'inspeccion'].forEach(function (id) {
      var check = byId(id);
      if (!check) return;
      check.addEventListener('change', function () {
        if (check.checked) {
          var otro = byId(id === 'arreglo' ? 'inspeccion' : 'arreglo');
          if (otro) otro.checked = false;
        }
        if (hayTipoElegido()) mostrarErrorTipo('');
      });
    });

    /* ---------- Pasos (celular y PC) ---------- */

    var TOTAL_PASOS = 2;
    var paso = 1;
    var pasos = form.querySelectorAll('.form-step');
    var puntos = form.querySelectorAll('.steps-item');
    var btnSiguiente = byId('stepNext');
    var btnAtras = byId('stepBack');

    // Muestra el paso n y oculta el otro (la clase is-current la usa el CSS).
    function mostrarPaso(n) {
      paso = n;
      form.setAttribute('data-paso', n);

      Array.prototype.forEach.call(pasos, function (p) {
        if (Number(p.getAttribute('data-step')) === n) {
          p.classList.add('is-current');
        } else {
          p.classList.remove('is-current');
        }
      });

      Array.prototype.forEach.call(puntos, function (d, i) {
        if (i + 1 === n) {
          d.classList.add('is-current');
        } else {
          d.classList.remove('is-current');
        }
      });

      formSection.scrollTop = 0;
    }

    function irAlPaso2() {
      mostrarPaso(2);
      // En PC dejamos el cursor en el primer campo; en celular no, para que no salte el teclado solo.
      var primero = byId('nombre');
      if (primero && !esTactil()) primero.focus({ preventScroll: true });
    }

    // "Siguiente": solo avanza si el paso 1 está completo.
    if (btnSiguiente) btnSiguiente.addEventListener('click', function () {
      if (validarPaso1()) {
        irAlPaso2();
      }
    });

    // "Atrás": vuelve al paso 1 sin borrar nada de lo escrito.
    if (btnAtras) btnAtras.addEventListener('click', function () {
      mostrarPaso(1);
    });

    // El formulario siempre funciona en dos pasos (celular y PC).
    form.classList.add('is-stepper');
    mostrarPaso(1);

    // El DNI solo admite números.
    var dniInput = byId('dni');
    if (dniInput) dniInput.addEventListener('input', function () {
      dniInput.value = dniInput.value.replace(/\D/g, '');
    });

    /* ---------- Tarjetas de servicio + panel ---------- */

    function seleccionarServicio(nombreServicio) {
      var info = SERVICE_INFO[nombreServicio];
      if (!info) return;

      Array.prototype.forEach.call(cards, function (card) {
        var activa = card.getAttribute('data-service') === nombreServicio;
        card.classList.toggle('is-active', activa);
        card.setAttribute('aria-pressed', activa ? 'true' : 'false');
        if (activa && panelIcon) {
          panelIcon.innerHTML = card.querySelector('.service-card-icon').innerHTML;
        }
      });

      if (panel) panel.style.setProperty('--panel-color', info.color);
      if (panelTitle) panelTitle.textContent = info.title;
      if (panelText) panelText.textContent = info.text;
      if (panelList) {
        panelList.innerHTML = '';
        info.items.forEach(function (item) {
          var li = document.createElement('li');
          li.textContent = item;
          panelList.appendChild(li);
        });
      }
    }

    var grilla = document.querySelector('.service-grid');
    if (grilla) grilla.addEventListener('click', function (e) {
      var card = e.target.closest('.service-card[data-service]');
      if (card) seleccionarServicio(card.getAttribute('data-service'));
    });

    /* ---------- Confirmación + WhatsApp del cliente ---------- */

    // Link para que el cliente nos escriba por WhatsApp con el resumen de su solicitud.
    function armarLinkWhatsapp(d) {
      var lineas = [
        'Hola, quiero solicitar un servicio técnico:',
        '*Equipo:* ' + (d.equipo || 'sin especificar'),
        '*Tipo:* ' + (d.tipos.length ? d.tipos.join(' y ') : 'sin especificar'),
        '*Detalle:* ' + (d.descripcion || 'sin detalles'),
        '*Nombre:* ' + d.solicitante,
        '*Teléfono:* ' + d.telefono
      ];
      return 'https://wa.me/' + WHATSAPP_NEGOCIO + '?text=' + encodeURIComponent(lineas.join('\n'));
    }

    function mostrarConfirmacion(flag, linkWhatsapp) {
      texto('confirmFlag', flag);

      var linkWsp = byId('confirmWhatsapp');
      if (!linkWsp) {
        linkWsp = document.createElement('a');
        linkWsp.id = 'confirmWhatsapp';
        linkWsp.className = 'btn-whatsapp-cliente'; // estilo en servicios.css
        linkWsp.target = '_blank';
        linkWsp.rel = 'noopener';
        linkWsp.textContent = 'Enviar por WhatsApp';
        confirmBox.appendChild(linkWsp);
      }
      linkWsp.href = linkWhatsapp;

      form.hidden = true;
      confirmBox.hidden = false;
      formSection.scrollTop = 0;
      confirmBox.focus();
    }

    /* ---------- Envío ---------- */

    form.addEventListener('submit', function (evento) {
      evento.preventDefault();

      if (envioEnCurso) return;

      // Enter en el paso 1: no se envía nada todavía, solo se valida el paso 1 y se avanza.
      if (paso < TOTAL_PASOS) {
        if (validarPaso1()) {
          irAlPaso2();
        }
        return;
      }

      // Paso 2: se revisa TODO (paso 1 y paso 2) antes de mandar el POST.
      if (!validarTodo()) return;

      envioEnCurso = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.setAttribute('aria-busy', 'true');
        submitBtn.textContent = 'Enviando solicitud…';
      }
      if (submitError) {
        submitError.hidden = true;
        submitError.textContent = '';
      }

      var arreglo = !!(byId('arreglo') || {}).checked;
      var inspeccion = !!(byId('inspeccion') || {}).checked;
      var marca = valor('marca');
      var modelo = valor('modelo');
      var descripcion = valor('descripcion');

      var tipos = [];
      if (arreglo) tipos.push('Mantenimiento');
      if (inspeccion) tipos.push('Inspección');

      var equipo = [marca, modelo].filter(Boolean).join(' ');

      var persona = V.partirNombre(valor('nombre'));
      var solicitante = [persona.nombre, persona.apellido].filter(Boolean).join(' ');

      texto('confirmSolicitante', 'Solicitante: ' + solicitante + ' · Tel: ' + valor('numero'));
      texto('confirmMarcaModelo', 'Equipo: ' + (equipo || 'sin especificar'));
      texto('confirmTipo', 'Tipo de atención: ' + (tipos.length ? tipos.join(' y ') : 'sin especificar'));
      texto('confirmDescripcion', 'Descripción: ' + (descripcion || 'sin detalles'));

      // Payload público para la API. El servidor asigna ID, fecha, baja y confirmación.
      var payload = {
        nombre: persona.nombre,
        apellido: persona.apellido,
        numero: valor('numero'),
        dni: valor('dni'),
        email: valor('email'),
        localidad: valor('localidad'),
        marca: marca,
        modelo: modelo,
        tipoArreglo: arreglo,
        tipoInspeccion: inspeccion,
        descripcion: descripcion
      };
      var datosConfirmacion = {
        equipo: equipo,
        tipos: tipos,
        descripcion: descripcion,
        solicitante: solicitante,
        telefono: valor('numero')
      };

      fetch(linkApi + '/servicios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          if (!res.ok) {
            return res.text().then(function (cuerpo) {
              throw new Error('HTTP ' + res.status + ' ' + cuerpo);
            });
          }
          mostrarConfirmacion('¡Solicitud enviada! Pronto nos comunicamos con vos.', armarLinkWhatsapp(datosConfirmacion));
        })
        .catch(function (error) {
          console.warn('No se pudo enviar al servidor:', error);
          if (submitError) {
            submitError.textContent = 'No pudimos enviar la solicitud. Revisá la conexión e intentá nuevamente.';
            submitError.hidden = false;
          }
        })
        .finally(function () {
          envioEnCurso = false;
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.removeAttribute('aria-busy');
            submitBtn.textContent = 'Enviar solicitud';
          }
        });
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        form.reset();
        limpiarTodosLosErrores();
        if (submitError) {
          submitError.hidden = true;
          submitError.textContent = '';
        }
        volverAlFormulario();
        var primero = byId('marca');
        if (primero) primero.focus();
      });
    }
  }
})();
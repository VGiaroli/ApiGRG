// Elementos fijos de la pantalla: se buscan una sola vez y se reutilizan.
const ui = {};
const IDS_UI = {
    buscador: 'buscador', entrega: 'filtro-entrega', visto: 'filtro-visto', tipo: 'filtro-tipo',
    desde: 'filtro-desde', hasta: 'filtro-hasta', contador: 'contador-solicitudes',
    paginacion: 'paginacion', filasPagina: 'filas-por-pagina', limpiar: 'limpiar-filtros',
    tabla: 'tabla-solicitudes'
};
// Se formatea con un solo formateador (crear uno por fila es lento).
const formatoFecha = new Intl.DateTimeFormat('es-AR');

document.addEventListener('DOMContentLoaded', function () {
    Object.keys(IDS_UI).forEach(k => { ui[k] = document.getElementById(IDS_UI[k]); });
    configurarFiltros();
    obtenerSolicitudes();
})

// La lista queda en memoria: los onclick de la fila pasan SOLO IDs
// (pasar objetos rompería el HTML por las comillas).
let solicitudes = [];

// Solicitud que se está viendo en el modal (null cuando el modal está en modo "agregar").
let solicitudActual = null;


let cargando = false;

// Paginación (en el navegador: la lista completa ya viene cargada y los filtros trabajan sobre ella).
let paginaActual = 1;
let filasPorPagina = 10;


// Si es true, al abrir una solicitud con el ojo queda marcada como "Visto".
const MARCAR_VISTO_AL_ABRIR = true;

// Debe coincidir con el enum EstadoConfirmacion del backend.
const ESTADOS_CONFIRMACION = {
    EnProceso: { cls: 'bg-warning text-dark', label: 'En proceso' },
    Terminado: { cls: 'bg-success',           label: 'Terminado' }
};

// Los datos vienen del formulario público, así que se escapan antes de insertarlos en el HTML.
function esc(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function avisarError(texto) {
    Swal.fire({ icon: 'error', text: texto });
}

function avisarOk(texto) {
    Swal.fire({
        text: texto,
        icon: "success",
        position: 'top-end',
        toast: true,
        timer: 3000,
        timerProgressBar: true,
        showConfirmButton: false
    });
}

function entregaDe(s) {
    return ESTADOS_CONFIRMACION[s.confirmacion] ? s.confirmacion : 'EnProceso';
}

/* ---------------- Carga ---------------- */

function mostrarCargando() {
    cargando = true;
    const anchos = ['70px', '120px', '140px', '100px', '90px', '70px', '80px', '32px'];
    const fila = '<tr>' + anchos.map(w =>
        "<td><span class='skeleton' style='width:" + w + "'></span></td>"
    ).join('') + '</tr>';

    // Tantas filas de esqueleto como filas por página (máx. 10) para que la tabla no "salte" al cargar.
    ui.tabla.innerHTML = (fila.repeat(Math.min(filasPorPagina, 10)));
    ui.paginacion.innerHTML = '';
    ui.contador.textContent = 'Cargando solicitudes...';
}

// mostrarEsqueleto = false para recargas silenciosas (por ejemplo después de guardar)
function obtenerSolicitudes(mostrarEsqueleto = true) {
    if (mostrarEsqueleto) mostrarCargando();

    authFetch('/servicios')
        .then(response => {
            if (!response.ok) throw new Error(`Error ${response.status}`);
            return response.json();
        })
        .then(lista => {
            solicitudes = lista.map(prepararSolicitud);
            cargando = false;
            aplicarFiltros();
        })
        .catch(error => {
            cargando = false;
            console.error("Error al obtener las solicitudes: ", error);
            ui.tabla.innerHTML = (
                "<tr><td colspan='8' class='table-message'>No se pudieron cargar las solicitudes. Revisá tu sesión e intentá de nuevo.</td></tr>"
            );
            ui.paginacion.innerHTML = '';
            ui.contador.textContent = 'No se pudieron cargar las solicitudes';
        });
}


/* ---------------- Buscador y filtros ---------------- */

function configurarFiltros() {
    // Cuando cambia un filtro se vuelve a la página 1.
    let esperaBusqueda;
    ui.buscador.addEventListener('input', function () {
        clearTimeout(esperaBusqueda);
        esperaBusqueda = setTimeout(cambioDeFiltro, 200);
    });
    ui.entrega.addEventListener('change', cambioDeFiltro);
    ui.visto.addEventListener('change', cambioDeFiltro);
    ui.tipo.addEventListener('change', cambioDeFiltro);

    // Rango de fechas: los dos campos y los atajos (Hoy, Últimos 7 días, Este mes).
    ui.desde.addEventListener('change', cambioDeFecha);
    ui.hasta.addEventListener('change', cambioDeFecha);
    document.querySelector('.date-shortcuts').addEventListener('click', function (e) {
        const boton = e.target.closest('[data-rango]');
        if (!boton) return;

        const rango = rangoAtajo(boton.dataset.rango);
        const yaActivo = ui.desde.value === rango.desde &&
                         ui.hasta.value === rango.hasta;

        // Segundo clic sobre el mismo atajo: quita el rango.
        ui.desde.value = yaActivo ? '' : rango.desde;
        ui.hasta.value = yaActivo ? '' : rango.hasta;
        cambioDeFecha();
    });

    ui.tabla.addEventListener('click', function (e) {
        const boton = e.target.closest('[data-ver]');
        if (boton) verSolicitud(Number(boton.dataset.ver));
    });

    ui.filasPagina.addEventListener('change', function () {
        filasPorPagina = Number(this.value);
        cambioDeFiltro();
    });

    // Un solo listener para todos los botones del paginador.
    ui.paginacion.addEventListener('click', function (e) {
        const boton = e.target.closest('[data-pagina]');
        if (!boton) return;

        const pagina = Number(boton.dataset.pagina);
        if (!pagina || pagina === paginaActual) return;

        paginaActual = pagina;
        aplicarFiltros();
        document.querySelector('.table-custom-container').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Limpiar vuelve a la vista inicial: solo las que están en proceso.
    ui.limpiar.addEventListener('click', function () {
        ui.buscador.value = '';
        ui.entrega.value = 'EnProceso';
        ui.visto.value = '';
        ui.tipo.value = '';
        ui.desde.value = '';
        ui.hasta.value = '';
        cambioDeFecha();
    });
}

/* ---------------- Filtro por fechas ---------------- */

// Fecha local como AAAA-MM-DD: es la misma que se ve en la tabla, así que filtra por lo que el usuario lee.
function fechaISO(valor) {
    const d = new Date(valor);
    if (isNaN(d)) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function rangoAtajo(nombre) {
    const hoy = new Date();
    const hasta = fechaISO(hoy);

    if (nombre === 'hoy') return { desde: hasta, hasta: hasta };
    if (nombre === '7dias') {
        const inicio = new Date(hoy);
        inicio.setDate(inicio.getDate() - 6);   // hoy y los 6 días anteriores
        return { desde: fechaISO(inicio), hasta: hasta };
    }
    if (nombre === 'mes') return { desde: fechaISO(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), hasta: hasta };
    return { desde: '', hasta: '' };
}

// Cambió una fecha o un atajo: se actualizan los controles y se vuelve a la primera página.
function cambioDeFecha() {
    const desde = ui.desde;
    const hasta = ui.hasta;

    // El calendario no deja elegir un "Hasta" anterior al "Desde" ni al revés.
    hasta.min = desde.value;
    desde.max = hasta.value;

    // Se resalta el atajo que coincide con el rango elegido.
    document.querySelectorAll('.date-shortcuts [data-rango]').forEach(function (boton) {
        const r = rangoAtajo(boton.dataset.rango);
        const activo = !!desde.value && desde.value === r.desde && hasta.value === r.hasta;
        boton.classList.toggle('active', activo);
        boton.setAttribute('aria-pressed', activo ? 'true' : 'false');
    });

    cambioDeFiltro();
}

// Minúsculas y sin tildes, para que "perez" encuentre "Pérez".
function normalizarTexto(t) {
    return String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// Deja listo, una sola vez por solicitud, el texto donde se busca y el día (AAAA-MM-DD) para filtrar.
function prepararSolicitud(s) {
    s._buscar = normalizarTexto([
        s.nombre, s.apellido, s.numero, s.dni, s.gmail,
        s.localidad, s.marca, s.modelo, s.descripcion
    ].join(' '));
    s._dia = fechaISO(s.fechaCreacion);
    return s;
}

function aplicarFiltros() {
    if (cargando) return;
    const texto = normalizarTexto(ui.buscador.value.trim());
    const entrega = ui.entrega.value; // '' = todas
    const visto = ui.visto.value;     // '' | 'true' | 'false'
    const tipo = ui.tipo.value;       // '' | 'mantenimiento' | 'inspeccion'
    let desde = ui.desde.value;       // '' o AAAA-MM-DD
    let hasta = ui.hasta.value;
    if (desde && hasta && desde > hasta) [desde, hasta] = [hasta, desde];  // si quedaron al revés, se dan vuelta

    // Las bajas anteriores (eliminado) siguen ocultas.
    const vigentes = solicitudes.filter(s => !s.eliminado);

    const lista = vigentes.filter(s => {
        if (entrega && entregaDe(s) !== entrega) return false;
        if (visto && String(!!s.visto) !== visto) return false;
        if (tipo === 'mantenimiento' && !s.tipoArreglo) return false;
        if (tipo === 'inspeccion' && !s.tipoInspeccion) return false;

        if (desde || hasta) {
            const dia = s._dia;
            if (!dia) return false;
            if (desde && dia < desde) return false;
            if (hasta && dia > hasta) return false;
        }

        return !texto || s._buscar.includes(texto);
    });

    // Si la página actual ya no existe (por ejemplo, se terminó la última fila de la última página), se vuelve a la última.
    const totalPaginas = Math.max(1, Math.ceil(lista.length / filasPorPagina));
    if (paginaActual > totalPaginas) paginaActual = totalPaginas;

    const inicio = (paginaActual - 1) * filasPorPagina;
    const pagina = lista.slice(inicio, inicio + filasPorPagina);

    mostrarSolicitudes(pagina);
    mostrarPaginacion(totalPaginas);

    let contador = lista.length === 0
        ? '0 de ' + vigentes.length + ' solicitudes'
        : (inicio + 1) + '–' + (inicio + pagina.length) + ' de ' + lista.length + ' solicitudes';
    if (lista.length !== vigentes.length) contador += ' (' + vigentes.length + ' en total)';
    ui.contador.textContent = contador;
}

// Filtro o buscador modificado: se empieza otra vez desde la primera página.
function cambioDeFiltro() {
    paginaActual = 1;
    aplicarFiltros();
}

/* ---------------- Tabla ---------------- */

function mostrarSolicitudes(listaSolicitudes) {
    if (listaSolicitudes.length === 0) {
        ui.tabla.innerHTML = (
            "<tr><td colspan='8' class='table-message'>No hay solicitudes que coincidan con los filtros.</td></tr>"
        );
        return;
    }

    // Se arma todo el HTML y se inserta de una sola vez (más rápido que un append por fila).
    const filas = listaSolicitudes.map(function (s) {
        let fecha = s.fechaCreacion ? formatoFecha.format(new Date(s.fechaCreacion)) : '';
        let equipo = [s.marca, s.modelo].filter(Boolean).join(' ');

        let tipos = '';
        if (s.tipoArreglo) tipos += "<span class='badge bg-warning text-dark me-1'>Mantenimiento</span>";
        if (s.tipoInspeccion) tipos += "<span class='badge bg-info text-dark'>Inspección</span>";
        if (!tipos) tipos = '-';

        let estado = badgeVisto(s.visto);
        let confirmacion = badgeConfirmacion(s.confirmacion);

        let acciones =
            "<button class='btn-action' title='Ver solicitud' data-ver='" + s.servicioID + "'><i class='bi bi-eye'></i></button>";

        return "<tr" + (s.visto ? "" : " class='fw-semibold'") + ">" +
            "<td>" + fecha + "</td>" +
            "<td>" + esc(s.nombre) + " " + esc(s.apellido) + "</td>" +
            "<td>" + esc(s.numero) + (s.gmail ? "<br><small>" + esc(s.gmail) + "</small>" : "") + "</td>" +
            "<td>" + (equipo ? esc(equipo) : '-') + "</td>" +
            "<td>" + tipos + "</td>" +
            "<td>" + estado + "</td>" +
            "<td>" + confirmacion + "</td>" +
            "<td class='text-center'>" + acciones + "</td>" +
            "</tr>";
    });

    ui.tabla.innerHTML = (filas.join(''));
}

/* ---------------- Paginación ---------------- */

// Siempre la primera, la última y la actual con sus vecinas: 1 … 4 [5] 6 … 12
function paginasVisibles(actual, total) {
    const nums = [1, total, actual - 1, actual, actual + 1]
        .filter(function (p, i, arr) { return p >= 1 && p <= total && arr.indexOf(p) === i; })
        .sort(function (x, y) { return x - y; });

    const resultado = [];
    nums.forEach(function (p, i) {
        const salto = i > 0 ? p - nums[i - 1] : 0;
        if (salto === 2) resultado.push(p - 1);       // un solo hueco: se muestra el número
        else if (salto > 2) resultado.push('...');
        resultado.push(p);
    });
    return resultado;
}

function mostrarPaginacion(totalPaginas) {
    const ul = ui.paginacion;
    if (totalPaginas <= 1) {
        ul.innerHTML = '';
        return;
    }

    const item = function (contenido, pagina, opciones) {
        opciones = opciones || {};
        return "<li class='page-item" + (opciones.activo ? " active" : "") + (opciones.deshabilitado ? " disabled" : "") + "'>" +
            "<button type='button' class='page-link' data-pagina='" + pagina + "'" +
            (opciones.activo ? " aria-current='page'" : "") +
            (opciones.deshabilitado ? " disabled" : "") +
            (opciones.etiqueta ? " aria-label='" + opciones.etiqueta + "'" : "") +
            ">" + contenido + "</button></li>";
    };

    let html = item("&laquo;", paginaActual - 1, { deshabilitado: paginaActual === 1, etiqueta: "Página anterior" });

    paginasVisibles(paginaActual, totalPaginas).forEach(function (p) {
        html += p === '...'
            ? "<li class='page-item disabled'><span class='page-link'>&hellip;</span></li>"
            : item(p, p, { activo: p === paginaActual });
    });

    html += item("&raquo;", paginaActual + 1, { deshabilitado: paginaActual === totalPaginas, etiqueta: "Página siguiente" });
    ul.innerHTML = html;
}

function badgeVisto(visto) {
    return visto
        ? "<span class='badge bg-success'><i class='bi bi-eye'></i> Visto</span>"
        : "<span class='badge bg-secondary'><i class='bi bi-eye-slash'></i> No visto</span>";
}

function badgeConfirmacion(estado) {
    let e = ESTADOS_CONFIRMACION[estado] || ESTADOS_CONFIRMACION.EnProceso;
    return "<span class='badge " + e.cls + "'>" + e.label + "</span>";
}

/* ---------------- Modal ---------------- */

// modoVer = true: campos en solo lectura + acciones. false: formulario para agregar.
function configurarModal(modoVer) {
    document.getElementById('camposSolicitud').disabled = modoVer;
    document.getElementById('modalTitulo').textContent = modoVer ? 'Solicitud de servicio' : 'Agregar Solicitud';
    document.getElementById('resumenVer').classList.toggle('d-none', !modoVer);
    document.getElementById('accionesVer').classList.toggle('d-none', !modoVer);
    document.getElementById('btnGuardar').classList.toggle('d-none', modoVer);
    document.getElementById('btnWhatsappTel').classList.toggle('d-none', !modoVer);
    if (modoVer) refrescarModal();
}

// Actualiza los badges y los textos de los botones según el estado actual.
function refrescarModal() {
    const s = solicitudActual;
    if (!s) return;

    actualizarBotonWhatsapp(s);

    const fecha = s.fechaCreacion ? formatoFecha.format(new Date(s.fechaCreacion)) : '';
    document.getElementById('resumenVer').innerHTML =
        badgeVisto(s.visto) + badgeConfirmacion(s.confirmacion) +
        (fecha ? "<span class='text-muted small ms-1'>Recibida el " + fecha + "</span>" : '');

    document.getElementById('btnVisto').innerHTML = s.visto
        ? "<i class='bi bi-eye-slash'></i> Marcar como no visto"
        : "<i class='bi bi-eye'></i> Marcar como visto";

    const btnEntrega = document.getElementById('btnEntrega');
    if (entregaDe(s) === 'EnProceso') {
        btnEntrega.className = 'btn btn-success';
        btnEntrega.innerHTML = "<i class='bi bi-check-lg'></i> Marcar como terminado";
    } else {
        btnEntrega.className = 'btn btn-outline-secondary';
        btnEntrega.innerHTML = "<i class='bi bi-arrow-counterclockwise'></i> Volver a en proceso";
    }
}

function llenarFormulario(s) {
    document.getElementById("nombre").value = s.nombre ?? '';
    document.getElementById("apellido").value = s.apellido ?? '';
    document.getElementById("numero").value = s.numero ?? '';
    document.getElementById("dni").value = s.dni ?? '';
    document.getElementById("gmail").value = s.gmail ?? '';
    document.getElementById("localidad").value = s.localidad ?? '';
    document.getElementById("marca").value = s.marca ?? '';
    document.getElementById("modelo").value = s.modelo ?? '';
    document.getElementById("tipoArreglo").checked = !!s.tipoArreglo;
    document.getElementById("tipoInspeccion").checked = !!s.tipoInspeccion;
    document.getElementById("descripcion").value = s.descripcion ?? '';
}

function limpiarFormulario() {
    ['nombre', 'apellido', 'numero', 'dni', 'gmail', 'localidad',
        'marca', 'modelo', 'descripcion'].forEach(function (id) {
            document.getElementById(id).value = "";
        });
    document.getElementById('tipoArreglo').checked = false;
    document.getElementById('tipoInspeccion').checked = false;
}

// Ojo de la fila: abre la solicitud en solo lectura.
function verSolicitud(id) {
    const s = solicitudes.find(x => x.servicioID === id);
    if (!s) return;

    solicitudActual = s;
    llenarFormulario(s);
    configurarModal(true);
    $("#modalRegistroServicio").modal('show');

    if (MARCAR_VISTO_AL_ABRIR && !s.visto) cambiarVisto(id, true);
}

function abrirModalCrear() {
    solicitudActual = null;
    limpiarFormulario();
    configurarModal(false);
    $("#modalRegistroServicio").modal('show');
}

/* ---------------- Acciones de la solicitud ---------------- */

function alternarVisto() {
    if (solicitudActual) cambiarVisto(solicitudActual.servicioID, !solicitudActual.visto);
}

function alternarEntrega() {
    if (!solicitudActual) return;
    const nuevo = entregaDe(solicitudActual) === 'EnProceso' ? 'Terminado' : 'EnProceso';
    cambiarConfirmacion(solicitudActual.servicioID, nuevo);
}

function cambiarVisto(id, visto) {
    authFetch('/servicios/' + id + '/visto', {
        method: 'PUT',
        body: JSON.stringify({ visto: visto })
    })
        .then(r => {
            if (!r.ok) throw new Error(`Error ${r.status}`);

            const s = solicitudes.find(x => x.servicioID === id);
            if (s) s.visto = visto;

            aplicarFiltros();
            if (solicitudActual && solicitudActual.servicioID === id) refrescarModal();
        })
        .catch(error => {
            console.error("Error al cambiar visto: ", error);
            avisarError("No se pudo actualizar el estado.");
        });
}

// Terminada = se oculta de la tabla (no se elimina). Se ve con el filtro "Terminados".
function cambiarConfirmacion(id, estado) {
    const configuracion = {
        Terminado: {
            title: '¿Marcar la solicitud como terminada?',
            text: 'Se va a ocultar de la tabla. La encontrás con el filtro "Terminados".',
            icon: 'question',
            confirmButtonText: 'Sí, terminada'
        },
        EnProceso: {
            title: '¿Volver la solicitud a "En proceso"?',
            icon: 'question',
            confirmButtonText: 'Sí, volver a en proceso'
        }
    }[estado];

    if (!configuracion) return;

    Swal.fire({
        title: configuracion.title,
        text: configuracion.text,
        icon: configuracion.icon,
        showCancelButton: true,
        confirmButtonColor: "#3085d6",
        cancelButtonColor: "#d33",
        confirmButtonText: configuracion.confirmButtonText,
        cancelButtonText: "Cancelar"
    }).then((result) => {
        if (!result.isConfirmed) return;

        authFetch('/servicios/' + id + '/confirmacion', {
            method: 'PUT',
            body: JSON.stringify({ confirmacion: estado })
        })
            .then(r => {
                if (!r.ok) throw new Error(`Error ${r.status}`);

                const s = solicitudes.find(x => x.servicioID === id);
                if (s) s.confirmacion = estado;

                $('#modalRegistroServicio').modal('hide');
                aplicarFiltros();
                avisarOk(estado === 'Terminado'
                    ? 'Solicitud terminada'
                    : 'La solicitud volvió a "En proceso"');
            })
            .catch(error => {
                console.error("Error al cambiar la confirmación: ", error);
                avisarError("No se pudo actualizar la confirmación.");
            });
    });
}

/* ---------------- WhatsApp ---------------- */

// Formatos argentinos -> "549" + 10 dígitos. Devuelve null si no se puede armar.
function normalizarTelefono(raw) {
    return ValidacionesServicio.normalizarTelefono(raw);
}

// Número de WhatsApp de la empresa (el mismo que usa servicios.js): 549 + característica + número.
const WHATSAPP_EMPRESA = '5493562453598';

// Link de WhatsApp para un número y un texto.
// En celular wa.me abre la app; en PC se abre WhatsApp Web directamente.
function urlWhatsapp(tel, texto) {
    const mensaje = encodeURIComponent(texto);
    const esMovil = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
    return esMovil
        ? 'https://wa.me/' + tel + '?text=' + mensaje
        : 'https://web.whatsapp.com/send?phone=' + tel + '&text=' + mensaje;
}

// Botón junto al teléfono: le escribe AL CLIENTE. Devuelve null si el teléfono no sirve.
function armarLinkWhatsapp(s) {
    const tel = normalizarTelefono(s.numero);
    if (!tel) return null;

    const nombre = [s.nombre, s.apellido].filter(Boolean).join(' ');
    const equipo = [s.marca, s.modelo].filter(Boolean).join(' ');
    return urlWhatsapp(tel, 'Hola ' + nombre +
        ', recibimos tu solicitud para *' + (equipo || 'tu equipo') + '*' +
        (s.descripcion ? '. Detalle: ' + s.descripcion : '') +
        '. ¡Gracias!');
}

// Botón del pie: manda el resumen de la solicitud AL NÚMERO DE LA EMPRESA.
function armarLinkWhatsappEmpresa(s) {
    const tipos = [];
    if (s.tipoArreglo) tipos.push('Mantenimiento');
    if (s.tipoInspeccion) tipos.push('Inspección');

    const nombre = [s.nombre, s.apellido].filter(Boolean).join(' ');
    const equipo = [s.marca, s.modelo].filter(Boolean).join(' ');
    return urlWhatsapp(WHATSAPP_EMPRESA, [
        'Solicitud de servicio N° ' + s.servicioID,
        '*Cliente:* ' + nombre,
        '*Teléfono:* ' + (s.numero || 'sin teléfono'),
        '*Equipo:* ' + (equipo || 'sin especificar'),
        '*Tipo:* ' + (tipos.length ? tipos.join(' y ') : 'sin especificar'),
        '*Detalle:* ' + (s.descripcion || 'sin detalles')
    ].join('\n'));
}

function enviarWhatsappActual() {
    if (!solicitudActual) return;
    window.open(armarLinkWhatsappEmpresa(solicitudActual), '_blank', 'noopener');
}

// Botón verde al lado del teléfono (en el modal del ojo). Solo se ve en modo "ver".
function actualizarBotonWhatsapp(s) {
    const boton = document.getElementById('btnWhatsappTel');
    if (!boton) return;

    const url = s ? armarLinkWhatsapp(s) : null;

    if (url) {
        boton.href = url;
        boton.classList.remove('disabled');
        boton.removeAttribute('aria-disabled');
        boton.title = 'Escribirle al cliente por WhatsApp';
    } else {
        // Sin teléfono válido el botón queda apagado y sin link.
        boton.removeAttribute('href');
        boton.classList.add('disabled');
        boton.setAttribute('aria-disabled', 'true');
        boton.title = 'El teléfono no es válido para armar el link de WhatsApp';
    }
}

/* ---------------- Agregar ---------------- */

function valor(id) {
    return document.getElementById(id).value.trim();
}

function guardarRegistro() {
    let nuevaSolicitud = {
        nombre: valor("nombre"),
        apellido: valor("apellido"),
        numero: valor("numero"),
        dni: valor("dni"),
        gmail: valor("gmail"),
        localidad: valor("localidad"),
        marca: valor("marca"),
        modelo: valor("modelo"),
        tipoArreglo: document.getElementById("tipoArreglo").checked,
        tipoInspeccion: document.getElementById("tipoInspeccion").checked,
        descripcion: valor("descripcion")
    }

    // Mismas reglas que el formulario público (/js/validaciones-servicio.js)
    const errores = ValidacionesServicio.validarTodo({
        nombre: nuevaSolicitud.nombre,
        apellido: nuevaSolicitud.apellido,
        numero: nuevaSolicitud.numero,
        dni: nuevaSolicitud.dni,
        email: nuevaSolicitud.gmail,
        localidad: nuevaSolicitud.localidad
    });
    const primerError = Object.values(errores)[0];
    if (primerError) {
        Swal.fire({ icon: 'warning', text: primerError });
        return;
    }

    fetch(`${linkApi}/servicios`, {
        method: 'POST',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        // El endpoint público espera "email" (el formulario de administración lo llama "gmail").
        body: JSON.stringify({ ...nuevaSolicitud, email: nuevaSolicitud.gmail })
    })
        .then(async response => {
            if (!response.ok) {
                const text = await response.text();
                throw new Error(text || `Error ${response.status}`);
            }
            $('#modalRegistroServicio').modal('hide');
           obtenerSolicitudes(false); // ahora
        })
        .catch(error => {
            console.error("Error al crear una solicitud: ", error);
            avisarError("No se pudo crear la solicitud.");
        });
}
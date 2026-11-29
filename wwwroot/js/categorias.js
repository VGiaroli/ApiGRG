document.addEventListener('DOMContentLoaded', function () {
    obtenerCategorias();
})

function obtenerCategorias() {
    fetch(`${linkApi}/categorias`)
        .then(response => response.json())
        .then(listaCategorias => mostrarCategorias(listaCategorias))
        .catch(error => console.error("Error al obtener las categorias: ", error))
}

function mostrarCategorias(listaCategorias) {
    $("#tabla-categorias").empty();

    $.each(listaCategorias, function (index, categoria) {
        let estadoCategoria = categoria.eliminado ? 'Inactivo' : 'Activo'

        let imagen = categoria.imagenUrl
            ? "<img src='" + categoria.imagenUrl + "' alt='' style='height:50px; width:50px; object-fit:cover; border-radius:6px;'>"
            : "-";

        let descripcion = categoria.descripcion ? categoria.descripcion : "-";

        let enInicio = categoria.destacada ? "<i class='bi bi-star-fill text-warning'></i>" : "-";

        $("#tabla-categorias").append(
            "<tr>" +
            "<td>" + categoria.nombreProducto + "</td>" +
            "<td>" + descripcion.substring(0, 20).toLowerCase() + "..." + "</td>" +
            "<td>" + imagen + "</td>" +
            "<td>" + estadoCategoria + "</td>" +
            "<td class='text-center'>" + enInicio + "</td>" +
            "<td class='text-center'>" +
            "<button class='btn-action' title='Editar' onclick='buscarCategoria(" + categoria.categoriaID + ")'><i class='bi bi-pencil-square'></i></button>" +
            "<button class='btn-action btn-delete' title='Eliminar' onclick='confirmarEliminar(" + categoria.categoriaID + ")'><i class='bi bi-trash'></i></button>" +
            "</td>" +
            "</tr>"
        )
    })
}

// Actualiza el "0/80" debajo de la descripción
function actualizarContador() {
    const descripcion = document.getElementById("descripcion");
    document.getElementById("contadorDescripcion").textContent = descripcion.value.length;
}

// Se ejecuta cuando el usuario elige un archivo: muestra la vista previa
function seleccionarImagen(input) {
    const preview = document.getElementById("imagenPreview");
    const archivo = input.files[0];

    if (archivo) {
        preview.src = URL.createObjectURL(archivo);
        preview.style.display = "block";
    } else {
        preview.src = "";
        preview.style.display = "none";
    }
}

// ==========================================================
// VALIDACIÓN DEL FORMULARIO
// ==========================================================

function marcarInvalido(input, idError) {
    input.classList.add("is-invalid");
    const error = document.getElementById(idError);
    if (error) error.style.display = "block";
}

function marcarValido(input, idError) {
    input.classList.remove("is-invalid");
    const error = document.getElementById(idError);
    if (error) error.style.display = "none";
}

function validarFormulario() {
    let esValido = true;
    const categoriaID = parseInt(document.getElementById("categoriaID").value) || 0;

    // --- Nombre: obligatorio siempre ---
    const nombreInput = document.getElementById("nombreProducto");
    const nombre = nombreInput.value.trim();

    if (!nombre) {
        marcarInvalido(nombreInput, "error-nombreProducto");
        esValido = false;
    } else {
        marcarValido(nombreInput, "error-nombreProducto");
    }

    // --- Descripción: obligatoria siempre, y con tope de 80 ---
    const descripcionInput = document.getElementById("descripcion");
    const descripcion = descripcionInput.value.trim();
    const errorDescripcion = document.getElementById("error-descripcion");

    if (!descripcion) {
        errorDescripcion.textContent = "La descripción es obligatoria.";
        marcarInvalido(descripcionInput, "error-descripcion");
        esValido = false;
    } else if (descripcion.length > 80) {
        errorDescripcion.textContent = "La descripción no puede superar los 80 caracteres.";
        marcarInvalido(descripcionInput, "error-descripcion");
        esValido = false;
    } else {
        marcarValido(descripcionInput, "error-descripcion");
    }

    // --- Imagen: obligatoria solo al crear (categoriaID == 0) ---
    const archivo = document.getElementById("imagenUrl").files[0];
    const errorImagen = document.getElementById("error-imagenUrl");
    const dropzone = document.querySelector(".dropzone");

    if (!archivo && categoriaID === 0) {
        errorImagen.textContent = "La imagen es obligatoria.";
        errorImagen.style.display = "block";
        if (dropzone) dropzone.classList.add("is-invalid");
        esValido = false;
    } else if (archivo) {
        const extensionesPermitidas = [".jpg", ".jpeg", ".png", ".webp"];
        const extension = "." + archivo.name.split(".").pop().toLowerCase();
        const pesoMaximo = 2 * 1024 * 1024; // 2 MB

        if (!extensionesPermitidas.includes(extension)) {
            errorImagen.textContent = "Solo se permiten imágenes JPG, PNG o WEBP.";
            errorImagen.style.display = "block";
            if (dropzone) dropzone.classList.add("is-invalid");
            esValido = false;
        } else if (archivo.size > pesoMaximo) {
            errorImagen.textContent = "La imagen no puede pesar más de 2 MB.";
            errorImagen.style.display = "block";
            if (dropzone) dropzone.classList.add("is-invalid");
            esValido = false;
        } else {
            errorImagen.style.display = "none";
            if (dropzone) dropzone.classList.remove("is-invalid");
        }
    } else {
        // editando y no tocó la imagen: está bien, se mantiene la anterior
        errorImagen.style.display = "none";
        if (dropzone) dropzone.classList.remove("is-invalid");
    }

    return esValido;
}

function limpiarErroresFormulario() {
    marcarValido(document.getElementById("nombreProducto"), "error-nombreProducto");
    marcarValido(document.getElementById("descripcion"), "error-descripcion");
    document.getElementById("error-imagenUrl").style.display = "none";
    const dropzone = document.querySelector(".dropzone");
    if (dropzone) dropzone.classList.remove("is-invalid");
}

// ==========================================================
// GUARDAR (crear / editar)
// ==========================================================

function guardarRegistro() {
    if (!validarFormulario()) {
        return;
    }

    let categoriaID = document.getElementById("categoriaID").value;
    let nombreProducto = document.getElementById("nombreProducto").value.trim().toUpperCase();
    let descripcion = document.getElementById("descripcion").value.trim();
    let eliminado = document.getElementById("eliminado").value === "true";
    let archivo = document.getElementById("imagenUrl").files[0];
    let destacada = document.getElementById("destacada").checked;

    let formData = new FormData();
    formData.append("CategoriaID", categoriaID);
    formData.append("NombreProducto", nombreProducto);
    formData.append("Descripcion", descripcion);
    formData.append("Eliminado", eliminado);
    formData.append("Destacada", destacada);
    if (archivo) {
        formData.append("Imagen", archivo);
    }

    const esEdicion = categoriaID > 0;

    if (esEdicion) {
        fetch(`${linkApi}/categorias/${categoriaID}`, {
            method: 'PUT',
            body: formData
        })
            .then(async response => {
                if (!response.ok) {
                    const text = await response.text();
                    throw new Error(text || `Error ${response.status}`);
                }
                $('#modalRegistroCategoria').modal('hide');
                mostrarExito("La categoría fue editada correctamente");
                obtenerCategorias();
            })
            .catch(error => mostrarError("Error al editar la categoria", error))
    }
    else {
        fetch(`${linkApi}/categorias`, {
            method: 'POST',
            body: formData
        })
            .then(async response => {
                if (!response.ok) {
                    const text = await response.text();
                    throw new Error(text || `Error ${response.status}`);
                }
                $('#modalRegistroCategoria').modal('hide');
                mostrarExito("La categoría fue creada correctamente");
                obtenerCategorias();
            })
            .catch(error => mostrarError("Error al crear una categoria", error));
    }
}

// Toast de éxito reutilizable (mismo estilo que ya usabas en eliminarCategoria)
function mostrarExito(mensaje) {
    Swal.fire({
        text: mensaje,
        icon: "success",
        position: 'top-end',
        toast: true,
        timer: 3000,
        timerProgressBar: true,
        showConfirmButton: false
    });
}

// Muestra el error en consola y también un aviso legible al usuario,
// sin importar qué forma tenga el JSON que devolvió el servidor
function mostrarError(titulo, error) {
    console.error(titulo + ": ", error);

    let mensaje = "Ocurrió un error inesperado. Probá de nuevo.";

    try {
        const data = JSON.parse(error.message);

        if (data.message) {
            // Nuestros BadRequest manuales: { message: "..." }
            mensaje = data.message;
        } else if (data.errors) {
            // Validación automática de ASP.NET: { errors: { Campo: ["..."] } }
            mensaje = Object.values(data.errors).flat().join("\n");
        } else if (data.title) {
            // ProblemDetails genérico (excepción no controlada)
            mensaje = data.title;
        }
    } catch (e) {
        // La respuesta no era JSON, dejamos el mensaje por defecto
    }

    Swal.fire({ icon: "error", title: titulo, text: mensaje });
}

function buscarCategoria(id) {
    fetch(`${linkApi}/categorias/${id}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
    })
        .then(response => {
            if (!response.ok) throw new Error("Error al obtener la categoria");
            return response.json();
        })
        .then(categoria => {
            document.getElementById("categoriaID").value = categoria.categoriaID;
            document.getElementById("nombreProducto").value = categoria.nombreProducto;
            document.getElementById("descripcion").value = categoria.descripcion ?? "";
            document.getElementById("eliminado").value = categoria.eliminado.toString();
            document.getElementById("destacada").checked = categoria.destacada;
            document.getElementById("contenedorEstado").style.display = 'block';
            document.getElementById('modalTitulo').textContent = "Editar Categoria";

            document.getElementById("imagenUrl").value = "";
            const preview = document.getElementById("imagenPreview");
            if (categoria.imagenUrl) {
                preview.src = categoria.imagenUrl;
                preview.style.display = "block";
            } else {
                preview.src = "";
                preview.style.display = "none";
            }

            actualizarContador();
            limpiarErroresFormulario();

            $("#modalRegistroCategoria").modal("show");
        })
        .catch(error => console.error("Error al obtener la categoria", error))
}

function confirmarEliminar(id) {
    Swal.fire({
        title: "Está seguro de Eliminar la Categoria?",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#3085d6",
        cancelButtonColor: "#d33",
        confirmButtonText: "Si, Eliminar!"
    }).then((result) => {
        if (result.isConfirmed) {
            eliminarCategoria(id);
        }
    });
}

function eliminarCategoria(id) {
    fetch(`${linkApi}/categorias/${id}`, {
        method: 'DELETE',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' }
    }).then(() => {
        mostrarExito("La categoria fue eliminada correctamente");
        obtenerCategorias();
    })
        .catch(error => console.error("Error al eliminar la categoria: ", error))
}

function abrirModalCrear() {
    limpiarFormulario();
    $("#modalRegistroCategoria").modal('show');
}

function limpiarFormulario() {
    document.getElementById('categoriaID').value = "0";
    document.getElementById('nombreProducto').value = "";
    document.getElementById('descripcion').value = "";
    document.getElementById('imagenUrl').value = "";
    document.getElementById('imagenPreview').src = "";
    document.getElementById("destacada").checked = false;
    document.getElementById('imagenPreview').style.display = 'none';
    document.getElementById('contenedorEstado').style.display = 'none';
    document.getElementById('modalTitulo').textContent = "Agregar Categoria";

    actualizarContador();
    limpiarErroresFormulario();
}

// Se ejecuta al tocar el interruptor "Mostrar en el inicio".
async function verificarLimiteDestacadas(checkbox) {
    if (!checkbox.checked) return;

    const idActual = parseInt(document.getElementById("categoriaID").value) || 0;

    try {
        const res = await fetch(`${linkApi}/categorias/destacadas`);
        if (!res.ok) return;

        const destacadas = await res.json();
        const otras = destacadas.filter(c => c.categoriaID !== idActual);

        if (otras.length >= 4) {
            checkbox.checked = false;

            Swal.fire({
                icon: "warning",
                title: "Ya llegaste al límite",
                text: "El inicio solo muestra 4 categorías: " +
                    otras.map(c => c.nombreProducto).join(", ") +
                    ". Quitá una antes de agregar otra."
            });
        }
    } catch (error) {
        console.error("Error al verificar las categorías del inicio", error);
    }
}

// Limpia el error de "nombre" apenas el usuario empieza a escribir
document.addEventListener('DOMContentLoaded', function () {
    const nombreInput = document.getElementById("nombreProducto");
    if (nombreInput) {
        nombreInput.addEventListener("input", function () {
            if (this.value.trim()) {
                marcarValido(this, "error-nombreProducto");
            }
        });
    }

    const descripcionInput = document.getElementById("descripcion");
    if (descripcionInput) {
        descripcionInput.addEventListener("input", function () {
            if (this.value.trim().length <= 80) {
                marcarValido(this, "error-descripcion");
            }
        });
    }

    const imagenInput = document.getElementById("imagenUrl");
    if (imagenInput) {
        imagenInput.addEventListener("change", function () {
            document.getElementById("error-imagenUrl").style.display = "none";
        });
    }
});
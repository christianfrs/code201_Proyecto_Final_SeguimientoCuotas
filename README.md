# 📊 Sistema de Gestión de Clientes y Comprobantes por Cobrar

Proyecto académico de frontend desarrollado para aplicar los conceptos vistos en clase, enfocado en la gestión de clientes, comprobantes por cobrar y seguimiento de cobranza.

---

## 🎯 Objetivo del Proyecto

Desarrollar un aplicativo web que permita a una empresa llevar un control organizado de sus cuentas por cobrar, facilitando:

- El registro y mantenimiento de clientes
- El registro de comprobantes por cobrar
- La actualización del estado de las comprobantes
- El seguimiento de gestiones de cobranza

El proyecto se desarrolla **sin backend ni base de datos real**, utilizando únicamente tecnologías vistas en clase y almacenamiento local.

---

## 🧑‍💻 Tecnologías Utilizadas

- HTML5
- HTML Semántico (`header`, `main`, `section`, `nav`, `footer`)
- CSS
- Tailwind CSS
- JavaScript (Vanilla JS)
- Manipulación del DOM
- Eventos y validaciones básicas
- `localStorage`
- Organización del código en carpetas

---

## 📁 Estructura del Proyecto

comprobantes-por-cobrar/
│
├── index.html ← Página principal / inicio
├── clientes.html ← Creación y gestión de clientes
├── comprobantes.html ← Registro y seguimiento de comprobantes
├── dashboard.html ← Panel de control (pendiente)
│
├── js/
│ ├── main.js ← Layout y navegación común
│ ├── clientes.js ← Lógica de clientes
│ ├── comprobantes.js ← Lógica de comprobanteción y cobranzas
│ └── dashboard.js ← Indicadores (pendiente)
│
├── utils/
│ ├── storage.js ← Manejo de datos en localStorage
│ └── validation.js ← Validaciones de formularios
│
├── assets/
│ └── logo.png
│
└── README.md


---

## 📋 Estado de Implementación de Historias de Usuario

### ✅ Historias Implementadas

| Código | Historia | Descripción | Estado |
|:--|:--|:--|:--|
| HU001 | Registro de cliente | Registrar datos de cliente y contactos | ✅ Completada |
| HU002 | Visualización de clientes | Ver lista de clientes registrados | ✅ Completada |
| HU003 | Mantenimiento de cliente | Editar o eliminar clientes | ✅ Completada |
| HU004 | Registro de comprobante por cobrar | Registrar nueva comprobante | ✅ Completada |
| HU005 | Gestión de estado de comprobante | Actualizar estado (Pagada / Cancelada) | ✅ Completada |
| HU006 | Seguimiento de cobranza | Registrar contactos de cobranza por comprobante | ✅ Completada |

**Avance actual: 6 de 9 historias implementadas (≈ 66%)**

---

### ⏳ Historias Pendientes

| Código | Historia | Descripción | Estado |
|:--|:--|:--|:--|
| HU007 | Visualización de indicadores | Dashboard con métricas generales | ⏳ Pendiente |
| HU008 | Alerta de vencimientos | Comprobantes próximas a vencer o vencidas | ⏳ Pendiente |
| HU009 | Reportes gráficos | Gráficos de estado y evolución | ⏳ Pendiente |

---

## 🏠 index.html – Página Principal

### Rol
- Punto de entrada del sistema.
- Contiene el **header**, **sidebar** y navegación hacia las demás secciones.

### Funcionalidades
- Navegación hacia:
  - Clientes
  - Comprobantes
  - Dashboard

---

## 👥 clientes.html – Creación y Gestión de Clientes

### Funcionalidades

#### Registro de Cliente
- Registro de:
  - RUC/DNI (único)
  - Razón social / nombre
  - Dirección fiscal
  - Contactos (nombre, celular, email)
- Validación de campos obligatorios.
- Persistencia en `localStorage`.

#### Gestión de Clientes
- Listado de clientes registrados.
- Acciones:
  - Editar cliente
  - Eliminar cliente (con confirmación)
- Búsqueda por RUC/DNI o Razón Social.
- Paginación simple.

### Historias Cubiertas
- HU001
- HU002
- HU003

---

## 📄 comprobantes.html – Registro y Seguimiento de Comprobantes

### Funcionalidades

#### Registro de Comprobante
- Selección de cliente registrado.
- Autocompletado de RUC.
- Registro de:
  - Número de comprobante
  - Monto
  - Fecha de emisión
  - Fecha de vencimiento
  - Estado inicial: **Pendiente**

#### Gestión de Comprobantes
- Listado de comprobantes con:
  - Cliente
  - RUC
  - Número de comprobante
  - Monto
  - Fechas
  - Estado
- Acciones:
  - Marcar como **Pagada**
  - Marcar como **Cancelada**
  - Eliminar comprobante

#### Seguimiento de Cobranza
- Registro de contactos de cobranza:
  - Fecha
  - Medio (Llamada, Email, WhatsApp)
  - Comentario
- Visualización del historial por comprobante.

### Historias Cubiertas
- HU004
- HU005
- HU006

---

## 📊 dashboard.html – Panel de Control (Pendiente)

> ⚠️ Nota:  
> Las funcionalidades descritas a continuación corresponden a requerimientos definidos.  
> La implementación del dashboard se encuentra pendiente.

### Funcionalidades Definidas
- Indicadores generales:
  - Total de clientes
  - Total de comprobantes
  - Comprobantes pendientes, pagadas y canceladas
  - Monto pendiente y cobrado
- Gráficos de estado y evolución.
- Alertas de comprobantes próximas a vencer.
- Filtros por rango de fechas.

### Historias Asociadas
- HU007
- HU008
- HU009

---

## ⚙️ Arquitectura y Buenas Prácticas

- Separación de lógica y renderizado.
- Uso de `DOMContentLoaded`.
- Uso de `localStorage` con `JSON.parse` y `JSON.stringify`.
- Delegación de eventos.
- Código organizado y legible.
- Enfoque académico y sin uso de frameworks.

---

## ▶️ Cómo Ejecutar el Proyecto

1. Abrir la carpeta del proyecto en **Visual Studio Code**.
2. Instalar la extensión **Live Server**.
3. Ejecutar `index.html` con **Open with Live Server**.
4. Navegar por el sistema usando el menú lateral.

> ⚠️ Importante:  
> Todas las páginas deben ejecutarse desde el mismo Live Server para que `localStorage` funcione correctamente.

---

## 👥 Equipo de Trabajo

- Nombre del integrante 1  
- Nombre del integrante 2  
- Nombre del integrante 3  

---

## 📝 Conclusión

El proyecto **Sistema de Gestión de Clientes y Comprobantes por Cobrar** permite aplicar de manera práctica los conceptos fundamentales de frontend, demostrando el uso correcto de JavaScript, manejo del DOM, almacenamiento local y organización del código.

El sistema implementa las funcionalidades principales del negocio y deja definidas las bases para futuras mejoras, como el dashboard de indicadores y reportes gráficos.

---
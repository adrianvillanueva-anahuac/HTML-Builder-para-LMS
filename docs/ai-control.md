# AI control con claves propias

Abre un proyecto y elige **Menú del proyecto → AI control → Agregar conexión**. Elige OpenAI o Google Gemini, dale un nombre reconocible e introduce tu clave personal. **Probar y conectar** consulta el catálogo de esa cuenta. Para crear contenido, la cuenta necesita permiso y cuota para el modelo elegido.

Marca las funciones que quieras asignar. Diseño editorial digital compone páginas. El especialista pedagógico organiza las explicaciones y actividades. El generador de imágenes crea ilustraciones a partir de una descripción. Cada función pertenece a una sola conexión en el proyecto. Al elegir una función ocupada verás quién la tiene y podrás moverla. Puedes conectar más de una clave del mismo proveedor.

Cada conexión tiene un botón junto al menú del proyecto. Ábrelo para cambiar el modelo y el nivel de una función. **Automático** usa el valor del proveedor. Los modelos de imagen pueden ofrecer calidad o resolución. Los ajustes se aplican a la siguiente solicitud.

## Diseñar y editar

1. Abre **Diseñar con IA** y describe a quién va dirigida la actividad y qué debería poder hacer el estudiante al terminar. También puedes empezar únicamente con los materiales.
2. En **Páginas nuevas**, escribe un entero entre 1 y 20 o deja el campo vacío. En automático, primero verás la cantidad sugerida, los objetivos y la razón de esa división. Puedes cambiar el número o pulsar **Desarrollar páginas propuestas**.
3. Puedes combinar hasta cinco archivos DOCX, Markdown, TXT o CSV (5 MB por archivo y 12 MB en total) con enlaces HTTPS, hasta 25 materiales. Para cada uno elige **Consultar**, **Insertar** o **Consultar e insertar**. Al consultar, la IA recibe el texto. Al insertar, el Builder reconoce videos y listas de YouTube, videos de Vimeo, diseños de Canva, interactivos de Genially, modelos de Sketchfab, presentaciones de Gamma e imágenes directas. Los muestra en sus bloques editables con acceso al original. Los archivos insertados aportan su texto. Solo los PDF ofrecen una descarga opcional, independiente de la consulta y de la inserción. Los demás enlaces y los PDF marcados para descarga aparecen en **Materiales de esta página**. Si la página llega al límite de 35 elementos, los materiales restantes se agrupan también en esa lista. Para consultar una página que requiere acceso, un video o un PDF enlazado, pega el fragmento que quieres trabajar. El texto de consulta admite hasta 60 000 caracteres en conjunto.
4. Con las dos funciones de texto asignadas, pedagogía prepara y revisa la secuencia. Diseño editorial desarrolla y revisa las páginas por parejas. Con una sola función de texto, su modelo realiza ambas tareas. La vista previa incluye una nota de revisión. Se hacen dos solicitudes para el plan y dos por cada tramo de una o dos páginas. Cada solicitud usa la cuenta del rol asignado.
5. Al pedir una ilustración, el modelo genera un borrador y recibe esa imagen en una segunda solicitud para revisarla. Comprueba el resultado, escribe un texto alternativo que describa lo que se ve, descarga el archivo y vincula su dirección HTTPS accesible al alumno. La función de imágenes por sí sola también admite materiales.
6. **Aceptar e insertar** añade las páginas como pestañas editables del proyecto, con un máximo de 35 elementos por página. Puedes deshacer el lote desde el menú del proyecto. En **Documentos a página**, las cuatro propuestas de composición conservan el texto original.

## Cómo se revisa cada disciplina

**Pedagogía.** El modelo identifica qué sabe ya el estudiante, qué debe conseguir y cómo podrá demostrarlo. Por ejemplo, en óptica puede pasar de observar la refracción a predecirla en otro medio. En historia puede contrastar dos testimonios atendiendo a su autor, fecha y contexto. La segunda pasada comprueba los prerrequisitos, la cobertura y la correspondencia entre objetivo y actividad. [Carnegie Mellon University sobre evaluación y objetivos](https://www.cmu.edu/teaching/designteach/design/assessments.html) · [IES sobre ejemplos y práctica](https://ies.ed.gov/ncee/wwc/PracticeGuide/1) · [Digital Inquiry Group sobre lectura histórica](https://www.inquirygroup.org/history-lessons/historical-thinking-chart)

**Diseño editorial.** El modelo busca relaciones que deben quedar a la vista. Una comparación con unidades comunes puede ocupar una tabla editable. Un procedimiento puede necesitar una lista ordenada y una actividad puede usar un acordeón para revelar pistas. En la revisión compara su borrador con las fuentes, conserva diferencias de interpretación y elimina navegación innecesaria. [CAST sobre construcción del conocimiento](https://udlguidelines.cast.org/representation/building-knowledge/)

**Ilustración.** La revisión usa los píxeles del primer resultado para corregir relaciones visuales, dirección, legibilidad y contraste. En arte, una actividad puede invitar a observar qué elementos se repiten en una obra y qué interpretación sustentan. En ciencias puede importar el sentido de una flecha. Si el gráfico comunica varias relaciones o datos, explica esas relaciones también en el texto de la página. [Project Zero sobre observación e interpretación](https://pz.harvard.edu/resources/see-think-wonder) · [W3C sobre imágenes complejas](https://www.w3.org/WAI/tutorials/images/complex/)

La revisión del mismo modelo permite corregir un borrador con criterios explícitos. Su eficacia depende de la tarea. El Builder aporta el material original y valida la estructura por código; el docente conserva la decisión sobre el contenido y su exactitud antes de insertarlo. [Madaan y colaboradores, Self-Refine](https://arxiv.org/abs/2303.17651) · [Huang y colaboradores, límites de la autocorrección](https://arxiv.org/abs/2310.01798)

## Credenciales y conexión

El servicio mantiene las claves solo en memoria. La pestaña conserva un identificador de sesión temporal por conexión. Desconectar revoca ese identificador. También caduca tras dos horas sin generar o al reiniciar el servicio. Un proyecto compartido conserva el nombre de las conexiones, los modelos y los ajustes por rol. Al abrirlo en otro equipo, elige **Reconectar** e introduce tu propia clave, o mueve la función a una conexión tuya.

En desarrollo, el servicio ya está integrado al abrir el Builder desde localhost o 127.0.0.1. Desde el directorio del proyecto:

~~~powershell
npm.cmd run dev -- --host 127.0.0.1 --port 3003 --strictPort
~~~

**Probar y conectar** consulta el catálogo desde el proceso que ejecuta el Builder. Si el aviso indica que la salida está bloqueada, inicia el servidor con permiso de conexión HTTPS al proveedor elegido (`api.openai.com` para OpenAI o `generativelanguage.googleapis.com` para Google Gemini). Si el proveedor rechaza la clave o deniega el acceso al catálogo, revisa la clave y sus permisos en la cuenta de ese proveedor.

## Versión publicada

Para habilitar el piloto desde GitHub Pages se necesita un servicio HTTPS. Se puede desplegar el servicio incluido manteniendo las claves por usuario.

1. En el servidor con las dependencias de Node del repositorio, define **AI_APP_ORIGIN** con el origen HTTPS exacto del Builder, por ejemplo https://organizacion.github.io (sin ruta ni barra final). La autorización cubre todo ese origen. Usa un dominio dedicado cuando se compartan subdominios entre aplicaciones de distinta confianza.
2. Ejecuta **npm run ai:serve** detrás de un proxy HTTPS que conserve la ruta **/__ai-control/**. El servicio escucha por defecto en 127.0.0.1:3010. Ajusta **PORT** o **AI_BIND** según el alojamiento. Usa una instancia para el piloto, ya que las sesiones viven en memoria. Excluye cuerpos de solicitudes y cabeceras de autorización de los registros del proxy.
3. En GitHub, configura la variable de repositorio **VITE_AI_CONTROL_URL** con la URL completa del servicio, por ejemplo https://ia.ejemplo.edu/__ai-control, y vuelve a compilar. La variable contiene únicamente una dirección pública. Para otro alojamiento estático configura el mismo valor al compilar Vite.

La comprobación **ai-control-check.html** usa proveedores simulados para ejercitar el flujo del editor. Las pruebas de **src/ai-control.test.ts** comprueban por separado qué operación, modelo y ajuste se envían a cada proveedor.


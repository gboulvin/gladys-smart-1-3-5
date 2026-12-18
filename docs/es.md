# Smart #1 / #3 / #5

Coches eléctricos Smart #1, #3, #5: batería, autonomía y carga

## Instalación

1. En Gladys, abre **Integraciones** y luego la tienda de integraciones externas.
2. Busca **Smart #1 / #3 / #5** y haz clic en **Instalar**.
3. Espera a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abre la pestaña **Configuración** e introduce el correo y la contraseña de tu cuenta **Hello Smart** (Europa). Guarda y usa **Probar la conexión**: la integración lista los vehículos de la cuenta.

- **Intervalo de actualización**: frecuencia de lectura de un vehículo (mínimo 5 minutos, la nube de Smart limita las peticiones frecuentes).
- **Umbral de batería baja**: nivel (%) por debajo del cual se activa _Batería baja_.

Las credenciales solo se envían a la nube de Smart y nunca se escriben en los logs.

## Uso

Lanza una búsqueda de dispositivos: cada vehículo de la cuenta aparece como un dispositivo (identificado por su VIN) con el **nivel de batería**, la **autonomía**, los estados **cargando** y **enchufado** y la **potencia de carga**. Los valores vienen de la nube de Smart: no se accede directamente al coche, así que la integración necesita Internet. Se pueden usar en paneles, escenas y gráficos de historial.

### Escenas y paneles

**Disparadores**: _Carga iniciada_, _Carga terminada_ y _Batería baja_, con las variables nombre del vehículo, nivel de batería y autonomía.

**Acción**: _Actualizar un vehículo_ lee el coche ahora y devuelve el nivel de batería, la autonomía y el estado de carga.

**Widget**: _Estado del vehículo_ muestra la batería, la autonomía y la carga del vehículo elegido en sus ajustes, con un botón de actualizar.

## Límites

Esta primera versión es de solo lectura: no envía órdenes al coche (climatización, cierre, inicio de carga). Se basa en la API de nube no oficial de Smart, usada por la integración de Home Assistant [SmartHashtag](https://github.com/DasBasti/SmartHashtag), que puede cambiar sin aviso. Una contraseña incorrecta no se reintenta automáticamente, para no bloquear tu cuenta.

## Ayuda

¿Una pregunta o un problema? Pregunta en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abre una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-smart-1-3-5/issues).

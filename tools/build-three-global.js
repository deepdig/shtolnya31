#!/usr/bin/env bun
/**
 * Пересборка глобальной (IIFE) сборки three.js: data/threejs/<версия>/build/three.global.js
 *
 * Зачем: r15x+ поставляется только ES-модулями (three.module.js + three.core.js).
 * Модули браузер не грузит по file:// (CORS, origin 'null'), поэтому для запуска
 * index.html двойным щелчком нужна обычная сборка, выставляющая window.THREE.
 *
 * В сборку попадают только классы и константы из списка NEEDED (ниже): остальное
 * tree-shaking выбрасывает, и файл меньше. Если в игре появился новый THREE.xxx,
 * допишите его имя в NEEDED и пересоберите.
 *
 * Запуск:  bun tools/build-three-global.js [версия]
 *          (по умолчанию 187)
 *
 * Требуются рядом исходники data/threejs/<версия>/build/three.module.js и
 * three.core.js (из npm-пакета three@<версия>, например
 * https://unpkg.com/three@0.187.0/build/three.module.js и three.core.js).
 */

import { stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const version = process.argv[ 2 ] ?? '187';

// Всё, что берут из THREE страницы проекта (index.html и data/*.html) и аддоны.
// Controls, Euler и Vector3 нужны PointerLockControls.js (Controls берётся не как THREE.Controls).
// Список сверен с grep по THREE.xxx во всех html/js проекта.
const NEEDED = [
	'ACESFilmicToneMapping',
	'AmbientLight',
	'BackSide',
	'BoxGeometry',
	'BufferGeometry',
	'CanvasTexture',
	'CatmullRomCurve3',
	'CircleGeometry',
	'ClampToEdgeWrapping',
	'Clock',
	'Color',
	'ConeGeometry',
	'Controls',
	'CylinderGeometry',
	'DataTexture',
	'DirectionalLight',
	'DoubleSide',
	'Euler',
	'Float32BufferAttribute',
	'Fog',
	'FogExp2',
	'Group',
	'HemisphereLight',
	'IcosahedronGeometry',
	'InstancedMesh',
	'Line',
	'LineBasicMaterial',
	'LinearFilter',
	'LinearMipmapLinearFilter',
	'MathUtils',
	'Matrix4',
	'Mesh',
	'MeshBasicMaterial',
	'MeshLambertMaterial',
	'MeshPhysicalMaterial',
	'MeshStandardMaterial',
	'Object3D',
	'OctahedronGeometry',
	'PCFSoftShadowMap',
	'PerspectiveCamera',
	'PlaneGeometry',
	'PointLight',
	'Quaternion',
	'RGBAFormat',
	'Raycaster',
	'RedFormat',
	'RepeatWrapping',
	'SRGBColorSpace',
	'Scene',
	'ShaderChunk',
	'ShaderMaterial',
	'SphereGeometry',
	'SpotLight',
	'Sprite',
	'SpriteMaterial',
	'TorusGeometry',
	'TubeGeometry',
	'Uint32BufferAttribute',
	'UnsignedByteType',
	'Vector2',
	'Vector3',
	'Vector4',
	'WebGLRenderer'
];

const root = resolve( dirname( fileURLToPath( import.meta.url ) ), '..' );
const buildDir = join( root, 'data', 'threejs', version, 'build' );
const modulePath = join( buildDir, 'three.module.js' );
const corePath = join( buildDir, 'three.core.js' );
const outfile = join( buildDir, 'three.global.js' );

// Временная точка входа лежит рядом с three.module.js, чтобы относительный импорт
// не зависел от расположения скрипта. После сборки удаляется.
const tmpEntry = join( buildDir, 'three.global.entry.tmp.js' );

try {

	await stat( modulePath );
	await stat( corePath );

} catch {

	console.error( `Не найдены исходники: ${ modulePath } или ${ corePath }` );
	process.exit( 1 );

}

const entrySource = [
	`import { ${ NEEDED.join( ', ' ) } } from './three.module.js';`,
	// Собираем обычный объект: namespace-объекты модулей заморожены,
	// а классическим аддонам нужно дописывать THREE.PointerLockControls.
	`globalThis.THREE = { ${ NEEDED.join( ', ' ) } };`,
	``
].join( '\n' );

await writeFile( tmpEntry, entrySource, 'utf8' );

let built = false;

try {

	const result = await Bun.build( {
		entrypoints: [ tmpEntry ],
		format: 'iife',
		minify: true,
		target: 'browser',
		outfile
	} );

	if ( result.success === false ) {

		for ( const log of result.logs ) console.error( log );
		process.exit( 1 );

	}

	// Bun.build() с опцией outfile в Bun 1.4 не пишет файл сам — сохраняем вручную.
	const artifact = result.outputs.find( ( o ) => o.kind === 'entry-point' ) ?? result.outputs[ 0 ];
	if ( ! artifact ) {

		console.error( 'Сборка не дала выходного файла' );
		process.exit( 1 );

	}
	await writeFile( outfile, new Uint8Array( await artifact.arrayBuffer() ) );
	built = true;

} finally {

	await unlink( tmpEntry ).catch( () => {} );

}

if ( built ) {

	const { size } = await stat( outfile );
	console.log( `three.js r${ version }: ${ outfile } (${ ( size / 1024 ).toFixed( 0 ) } КБ)` );

}

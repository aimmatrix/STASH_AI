import type { buildSculptureMesh } from './solonSculpture';

type Mesh = ReturnType<typeof buildSculptureMesh>;

/** Browser renderer for the same lit, depth-sorted mesh used by native Skia. */
export function createSculptureRenderer(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
    if (!gl) return null;
    const vertexSource = 'attribute vec2 position; attribute vec3 color; varying vec3 shade; void main(){gl_Position=vec4(position.x*2.0-1.0,1.0-position.y*2.0,0.0,1.0);shade=color;}';
    const fragmentSource = 'precision mediump float;varying vec3 shade;void main(){gl_FragColor=vec4(shade,1.0);}';
    const program = gl.createProgram();
    if (!program) return null;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]] as const) {
        const shader = gl.createShader(type);
        if (!shader) { gl.deleteProgram(program); return null; }
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            gl.deleteShader(shader); gl.deleteProgram(program); return null;
        }
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
    gl.useProgram(program);
    const vertexBuffer = gl.createBuffer(), indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    const position = gl.getAttribLocation(program, 'position'), color = gl.getAttribLocation(program, 'color');
    gl.enableVertexAttribArray(position); gl.enableVertexAttribArray(color);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(color, 3, gl.FLOAT, false, 20, 8);
    return {
        draw(mesh: Mesh) {
            const data = new Float32Array(mesh.vertices.length * 5);
            for (let i = 0; i < mesh.vertices.length; i++) {
                const rgb = mesh.colors[i].slice(4, -1).split(',').map(Number);
                data.set([mesh.vertices[i].x, mesh.vertices[i].y, rgb[0] / 255, rgb[1] / 255, rgb[2] / 255], i * 5);
            }
            const width = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
            if (canvas.width !== width) { canvas.width = width; canvas.height = width; gl.viewport(0, 0, width, width); }
            gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.DYNAMIC_DRAW);
            gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
        },
        dispose() { gl.deleteBuffer(vertexBuffer); gl.deleteBuffer(indexBuffer); gl.deleteProgram(program); },
    };
}

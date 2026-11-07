// Recorta el sujeto de una foto (fondo transparente, cortado al contenido) con Vision, el recorte de primer plano de
// macOS: sin modelos que bajar ni Python. Lo usa buscar-recursos.mjs («recorte» y «foto --recortar»).
//
//   swift recortar.swift <foto> <salida.png>
//
// Sale con 2 si Vision no encuentra un sujeto claro (una foto de paisaje, una textura): esa foto va entera.
import AppKit
import CoreImage
import Vision

let args = CommandLine.arguments
guard args.count >= 3 else {
    FileHandle.standardError.write("Uso: swift recortar.swift <foto> <salida.png>\n".data(using: .utf8)!)
    exit(64)
}
let entrada = URL(fileURLWithPath: args[1])
let salida = URL(fileURLWithPath: args[2])

guard let fuente = CIImage(contentsOf: entrada, options: [.applyOrientationProperty: true]) else {
    FileHandle.standardError.write("No pude leer \(entrada.path)\n".data(using: .utf8)!)
    exit(1)
}

let pedido = VNGenerateForegroundInstanceMaskRequest()
let manejador = VNImageRequestHandler(ciImage: fuente)
do { try manejador.perform([pedido]) } catch {
    FileHandle.standardError.write("Vision falló: \(error.localizedDescription)\n".data(using: .utf8)!)
    exit(1)
}
guard let resultado = pedido.results?.first, !resultado.allInstances.isEmpty else {
    FileHandle.standardError.write("No hay un sujeto claro que recortar.\n".data(using: .utf8)!)
    exit(2)
}

do {
    // Todas las instancias juntas (una persona con lo que sostiene, varios objetos del primer plano).
    let buffer = try resultado.generateMaskedImage(ofInstances: resultado.allInstances, from: manejador, croppedToInstancesExtent: true)
    let imagen = CIImage(cvPixelBuffer: buffer)
    let contexto = CIContext()
    guard let espacio = CGColorSpace(name: CGColorSpace.sRGB) else { exit(1) }
    try contexto.writePNGRepresentation(of: imagen, to: salida, format: .RGBA8, colorSpace: espacio)
    let cubierto = resultado.allInstances.count
    print("\(salida.path)  (\(cubierto) sujeto(s), \(Int(imagen.extent.width))×\(Int(imagen.extent.height)))")
} catch {
    FileHandle.standardError.write("No pude escribir el recorte: \(error.localizedDescription)\n".data(using: .utf8)!)
    exit(1)
}

// Lee el texto de imágenes con Vision (macOS): por cada imagen, las líneas con su caja normalizada (0–1, origen arriba).
// Uso: ocr <img1> <img2> ...   → JSON en stdout
import Foundation
import Vision
import AppKit

var salida: [[String: Any]] = []
for ruta in CommandLine.arguments.dropFirst() {
    guard let img = NSImage(contentsOfFile: ruta), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
        salida.append(["img": ruta, "lineas": []]); continue
    }
    let pedido = VNRecognizeTextRequest()
    pedido.recognitionLevel = .accurate
    pedido.usesLanguageCorrection = false
    pedido.recognitionLanguages = ["es-ES", "en-US", "pt-BR"]
    try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([pedido])
    var lineas: [[String: Any]] = []
    for o in pedido.results ?? [] {
        guard let c = o.topCandidates(1).first else { continue }
        let b = o.boundingBox
        lineas.append(["texto": c.string, "conf": c.confidence, "x": b.minX, "y": 1 - b.maxY, "w": b.width, "h": b.height])
    }
    salida.append(["img": ruta, "ancho": cg.width, "alto": cg.height, "lineas": lineas])
}
let datos = try! JSONSerialization.data(withJSONObject: salida, options: [])
FileHandle.standardOutput.write(datos)

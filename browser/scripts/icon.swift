import AppKit

let target = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let markURL = URL(fileURLWithPath: CommandLine.arguments[2])
let variants = [(16, 1), (16, 2), (32, 1), (32, 2), (128, 1), (128, 2), (256, 1), (256, 2), (512, 1), (512, 2)]

enum Palette: String, CaseIterable {
    case classic, indigo, graphite

    var colors: (base: NSColor, edge: NSColor, auraA: NSColor, auraB: NSColor, rim: NSColor, mark: NSColor) {
        switch self {
        case .classic:
            // Warm velvety terracotta-plum spotlight (fixes old diagonal clipping glitch)
            return (color(0.24, 0.11, 0.16), color(0.11, 0.06, 0.09),
                    color(0.86, 0.41, 0.28, 0.88), color(0.68, 0.25, 0.36, 0.56),
                    color(1, 0.89, 0.82, 0.22), color(1, 0.96, 0.90))
        case .indigo:
            // Deep obsidian + signature Kraj sapphire-indigo aura
            return (color(0.06, 0.07, 0.13), color(0.03, 0.04, 0.07),
                    color(0.26, 0.42, 0.92, 0.88), color(0.42, 0.28, 0.78, 0.62),
                    color(0.76, 0.84, 1, 0.24), color(0.95, 0.97, 1))
        case .graphite:
            // Silky matte titanium-obsidian with quiet cool spotlight
            return (color(0.11, 0.12, 0.15), color(0.05, 0.06, 0.08),
                    color(0.36, 0.40, 0.49, 0.76), color(0.22, 0.26, 0.34, 0.54),
                    color(0.86, 0.90, 0.96, 0.20), color(0.95, 0.96, 0.98))
        }
    }
}

func color(_ red: CGFloat, _ green: CGFloat, _ blue: CGFloat, _ alpha: CGFloat = 1) -> NSColor {
    NSColor(srgbRed: red, green: green, blue: blue, alpha: alpha)
}

func drawMark(_ ink: NSColor) {
    ink.setFill()
    let top = NSBezierPath()
    top.move(to: NSPoint(x: 302, y: 510))
    top.curve(to: NSPoint(x: 374, y: 702),
              controlPoint1: NSPoint(x: 270, y: 574), controlPoint2: NSPoint(x: 296, y: 656))
    top.curve(to: NSPoint(x: 647, y: 706),
              controlPoint1: NSPoint(x: 458, y: 752), controlPoint2: NSPoint(x: 566, y: 745))
    top.curve(to: NSPoint(x: 733, y: 543),
              controlPoint1: NSPoint(x: 725, y: 668), controlPoint2: NSPoint(x: 759, y: 602))
    top.curve(to: NSPoint(x: 506, y: 481),
              controlPoint1: NSPoint(x: 703, y: 479), controlPoint2: NSPoint(x: 584, y: 510))
    top.curve(to: NSPoint(x: 302, y: 510),
              controlPoint1: NSPoint(x: 420, y: 450), controlPoint2: NSPoint(x: 337, y: 440))
    top.close()
    top.fill()

    let bottom = NSBezierPath()
    bottom.move(to: NSPoint(x: 317, y: 382))
    bottom.curve(to: NSPoint(x: 494, y: 401),
                 controlPoint1: NSPoint(x: 343, y: 439), controlPoint2: NSPoint(x: 425, y: 426))
    bottom.curve(to: NSPoint(x: 688, y: 443),
                 controlPoint1: NSPoint(x: 564, y: 376), controlPoint2: NSPoint(x: 652, y: 487))
    bottom.curve(to: NSPoint(x: 629, y: 291),
                 controlPoint1: NSPoint(x: 727, y: 403), controlPoint2: NSPoint(x: 709, y: 325))
    bottom.curve(to: NSPoint(x: 317, y: 382),
                 controlPoint1: NSPoint(x: 515, y: 238), controlPoint2: NSPoint(x: 377, y: 268))
    bottom.close()
    bottom.fill()
}

func render(pixels: Int, app: Bool, palette: Palette = .classic) -> Data {
    let image = NSImage(size: NSSize(width: pixels, height: pixels), flipped: false) { _ in
        let ratio = CGFloat(pixels) / 1024
        let transform = NSAffineTransform()
        transform.scale(by: ratio)
        transform.concat()

        if app {
            let colors = palette.colors
            let frame = NSRect(x: 64, y: 64, width: 896, height: 896)
            let plate = NSBezierPath(roundedRect: frame, xRadius: 222, yRadius: 222)
            NSGraphicsContext.saveGraphicsState()
            plate.addClip()
            NSGradient(starting: colors.edge, ending: colors.base)!
                .draw(in: plate, angle: 90)
            // Primary velvety aura core centered slightly below the mark
            let coreClear = colors.auraA.withAlphaComponent(0)
            NSGradient(starting: colors.auraA, ending: coreClear)!
                .draw(fromCenter: NSPoint(x: 512, y: 470), radius: 0,
                      toCenter: NSPoint(x: 512, y: 470), radius: 540,
                      options: [.drawsAfterEndingLocation])
            // Secondary subtle offset glow for depth
            let rimClear = colors.auraB.withAlphaComponent(0)
            NSGradient(starting: colors.auraB, ending: rimClear)!
                .draw(fromCenter: NSPoint(x: 660, y: 740), radius: 0,
                      toCenter: NSPoint(x: 660, y: 740), radius: 460,
                      options: [.drawsAfterEndingLocation])
            NSGraphicsContext.restoreGraphicsState()
            colors.rim.setStroke()
            plate.lineWidth = 4
            plate.stroke()
            drawMark(colors.mark)
        } else {
            let markFrame = NSAffineTransform()
            markFrame.translateX(by: -388, yBy: -388)
            markFrame.scale(by: 1.76)
            markFrame.concat()
            drawMark(.white)
        }
        return true
    }
    let bitmap = NSBitmapImageRep(data: image.tiffRepresentation!)!
    return bitmap.representation(using: .png, properties: [:])!
}

for (size, scale) in variants {
    let name = "icon_\(size)x\(size)\(scale == 2 ? "@2x" : "").png"
    try render(pixels: size * scale, app: true).write(to: target.appendingPathComponent(name))
}
try render(pixels: 128, app: false).write(to: markURL)

if CommandLine.arguments.count > 3 {
    let destination = URL(fileURLWithPath: CommandLine.arguments[3], isDirectory: true)
    try FileManager.default.createDirectory(at: destination, withIntermediateDirectories: true)
    for palette in Palette.allCases {
        try render(pixels: 256, app: true, palette: palette)
            .write(to: destination.appendingPathComponent("\(palette.rawValue).png"))
    }
}

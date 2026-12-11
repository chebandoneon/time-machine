// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "TimeMachineKit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "TimeMachineKit", targets: ["TimeMachineKit"]),
    ],
    targets: [
        .target(
            name: "TimeMachineKit",
            resources: [.copy("Resources/Seed")]
        ),
        .testTarget(
            name: "TimeMachineKitTests",
            dependencies: ["TimeMachineKit"],
            resources: [.copy("Fixtures")]
        ),
    ]
)

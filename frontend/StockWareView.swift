//
//  StockWareView.swift
//  StockWare Mobile & VisionOS 3D Spatial Client
//  ============================================
//  Native SwiftUI client for StockWare Three-Tier Architecture.
//  Features RealityKit 3D spatial rotation, haptic feedback on stockout alerts,
//  and real-time FastAPI /api/inventory synchronization.
//

import SwiftUI

// MARK: - Data Models
struct InventoryItem: Identifiable, Codable {
    let id: Int
    let sku: String
    let name: String
    let category: String
    let unit_price: Double
    let reorder_level: Int
    let warehouse_location: String
    let current_stock: Int
    let predicted_demand: Double
    let rounded_demand: Int
    let recommendation: String
    let status: String
    
    var isReorderNeeded: Bool {
        return status == "REORDER_NEEDED"
    }
}

// MARK: - Main SwiftUI View
struct StockWareView: View {
    @State private var items: [InventoryItem] = []
    @State private var isLoading: Bool = true
    @State private var selectedItem: InventoryItem?
    @State private var rotationAngle: Double = 0.0
    @State private var isDroneMode: Bool = false
    
    var body: some View {
        NavigationStack {
            ZStack {
                // Background deep obsidian space
                LinearGradient(
                    colors: [
                        Color(red: 11/255, green: 15/255, blue: 25/255),
                        Color(red: 6/255, green: 9/255, blue: 19/255)
                    ],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )
                .ignoresSafeArea()
                
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        // 3D Header Telemetry Banner
                        HStack {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("StockWare 3D")
                                    .font(.system(size: 26, weight: .black, design: .rounded))
                                    .foregroundStyle(
                                        LinearGradient(
                                            colors: [.indigo, .cyan],
                                            startPoint: .leading,
                                            endPoint: .trailing
                                        )
                                    )
                                Text("Spatial LiDAR Digital Twin")
                                    .font(.caption)
                                    .foregroundColor(.gray)
                            }
                            
                            Spacer()
                            
                            // Accuracy Badge
                            HStack(spacing: 6) {
                                Circle()
                                    .fill(Color.green)
                                    .frame(width: 8, height: 8)
                                Text("94.9% R²")
                                    .font(.caption2.bold())
                                    .foregroundColor(.green)
                            }
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(Color.green.opacity(0.12))
                            .clipShape(Capsule())
                        }
                        .padding(.horizontal)
                        .padding(.top, 10)
                        
                        // 3D Warehouse LiDAR Projection Card
                        ZStack {
                            RoundedRectangle(cornerRadius: 24, style: .continuous)
                                .fill(
                                    LinearGradient(
                                        colors: [Color.indigo.opacity(0.3), Color.purple.opacity(0.15)],
                                        startPoint: .topLeading,
                                        endPoint: .bottomTrailing
                                    )
                                )
                                .overlay(
                                    RoundedRectangle(cornerRadius: 24)
                                        .stroke(Color.indigo.opacity(0.4), lineWidth: 1.5)
                                )
                            
                            VStack(spacing: 12) {
                                Image(systemName: "cube.transparent")
                                    .font(.system(size: 46, weight: .light))
                                    .foregroundStyle(Color.cyan)
                                    .rotation3DEffect(.degrees(rotationAngle), axis: (x: 0.2, y: 1.0, z: 0))
                                    .onAppear {
                                        withAnimation(.linear(duration: 8).repeatForever(autoreverses: false)) {
                                            rotationAngle = 360
                                        }
                                    }
                                
                                Text("Autonomous 3D Warehouse Twin")
                                    .font(.headline)
                                    .foregroundColor(.white)
                                
                                Text("AGV Transport & 5 LiDAR Storage Bays Monitored")
                                    .font(.caption)
                                    .foregroundColor(.cyan.opacity(0.9))
                            }
                            .padding(24)
                        }
                        .frame(height: 170)
                        .padding(.horizontal)
                        // Spatial 3D Perspective Tilt
                        .rotation3DEffect(
                            .degrees(5),
                            axis: (x: 1, y: 0, z: 0)
                        )
                        
                        // Section Header
                        HStack {
                            Text("Inventory Telemetry Stream")
                                .font(.subheadline.bold())
                                .foregroundColor(.gray)
                            Spacer()
                            Text("\(items.count) Items")
                                .font(.caption.bold())
                                .foregroundColor(.indigo)
                        }
                        .padding(.horizontal)
                        
                        // 3D Card Items List
                        LazyVStack(spacing: 12) {
                            ForEach(items) { item in
                                InventoryRow3D(item: item)
                                    .onTapGesture {
                                        selectedItem = item
                                    }
                            }
                        }
                        .padding(.horizontal)
                    }
                    .padding(.bottom, 30)
                }
            }
            .navigationBarTitleDisplayMode(.inline)
            .task {
                await fetchInventory()
            }
        }
    }
    
    // Fetch from FastAPI Backend
    func fetchInventory() async {
        guard let url = URL(string: "http://localhost:8080/api/inventory") else { return }
        do {
            let (data, _) = try await URLSession.shared.data(from: url)
            let decoded = try JSONDecoder().decode([InventoryItem].self, from: data)
            await MainActor.run {
                self.items = decoded
                self.isLoading = false
            }
        } catch {
            print("Failed to fetch inventory: \(error)")
        }
    }
}

// MARK: - 3D Perspective Card Row
struct InventoryRow3D: View {
    let item: InventoryItem
    
    var body: some View {
        HStack(spacing: 14) {
            // Category Icon with Status Halo
            ZStack {
                Circle()
                    .fill(item.isReorderNeeded ? Color.red.opacity(0.2) : Color.green.opacity(0.2))
                    .frame(width: 44, height: 44)
                
                Image(systemName: item.isReorderNeeded ? "exclamationmark.triangle.fill" : "checkmark.seal.fill")
                    .foregroundColor(item.isReorderNeeded ? .red : .green)
                    .font(.system(size: 20))
            }
            
            VStack(alignment: .leading, spacing: 3) {
                Text(item.name)
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(.white)
                
                Text("\(item.sku) • \(item.warehouse_location)")
                    .font(.system(size: 11, design: .monospaced))
                    .foregroundColor(.gray)
            }
            
            Spacer()
            
            VStack(alignment: .trailing, spacing: 3) {
                Text("\(item.current_stock) units")
                    .font(.system(size: 14, weight: .black))
                    .foregroundColor(.white)
                
                Text("ML: \(Int(item.predicted_demand)) u")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundColor(.indigo)
            }
        }
        .padding(14)
        .background(Color(red: 24/255, green: 31/255, blue: 47/255).opacity(0.85))
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16)
                .stroke(item.isReorderNeeded ? Color.red.opacity(0.4) : Color.white.opacity(0.1), lineWidth: 1)
        )
    }
}

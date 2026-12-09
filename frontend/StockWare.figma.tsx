/**
 * StockWare Figma Code Connect Template
 * Connects Figma canvas components to React dashboard implementation.
 * Figma File: https://www.figma.com/design/60AzRfdHlRoRN0UibJqQ2q
 */

import figma from '@figma/code-connect';
import App from './src/App';
import WarehouseDigitalTwin3D from './src/components/WarehouseDigitalTwin3D';
import DemandTrendChart from './src/components/DemandTrendChart';
import Product3DViewer from './src/components/Product3DViewer';

// Connect Main Dashboard Canvas
figma.connect(
  App,
  'https://www.figma.com/design/60AzRfdHlRoRN0UibJqQ2q?node-id=2-2',
  {
    props: {
      statusBadge: figma.string('FastAPI & Random Forest Active (94.9% R²)'),
      inventoryCount: figma.enum('Active SKUs', {
        '5 Active': 5
      })
    },
    example: () => <App />
  }
);

// Connect 3D Warehouse Digital Twin Component
figma.connect(
  WarehouseDigitalTwin3D,
  'https://www.figma.com/design/60AzRfdHlRoRN0UibJqQ2q?node-id=2-2#twinGraphic',
  {
    props: {
      inventory: figma.boolean('inventoryData'),
      selectedItemId: figma.enum('selectedBay', {
        'Bay 12': 1,
        'Bay 04': 2,
        'Bin 08': 3,
        'Bin 22': 4,
        'Secure Room 1': 5
      })
    },
    example: ({ inventory, selectedItemId }) => (
      <WarehouseDigitalTwin3D
        inventory={inventory}
        selectedItemId={selectedItemId}
        onSelectItem={(item) => console.log('Selected Bay:', item.name)}
      />
    )
  }
);

// Connect 3D Product Hologram Viewer
figma.connect(
  Product3DViewer,
  'https://www.figma.com/design/60AzRfdHlRoRN0UibJqQ2q?node-id=3-2#productViewer',
  {
    props: {
      sku: figma.string('SKU-WM01'),
      name: figma.string('Wireless Ergonomic Mouse')
    },
    example: ({ sku, name }) => (
      <Product3DViewer sku={sku} name={name} />
    )
  }
);

// Connect Demand Trend Sparkline Component
figma.connect(
  DemandTrendChart,
  'https://www.figma.com/design/60AzRfdHlRoRN0UibJqQ2q?node-id=2-2#sparkline',
  {
    props: {
      currentStock: figma.integer('currentStock'),
      predictedDemand: figma.integer('predictedDemand'),
      isAlert: figma.boolean('isAlert')
    },
    example: ({ currentStock, predictedDemand, isAlert }) => (
      <DemandTrendChart
        currentStock={currentStock}
        predictedDemand={predictedDemand}
        isAlert={isAlert}
      />
    )
  }
);

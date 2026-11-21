# joe-models

Reusable model definitions and building blocks for the JOE Framework, providing common domain model patterns and composite structures ready to use in your applications.

## Overview

`joe-models` is a library of pre-built, validated model definitions that serve as foundational building blocks for domain models. It provides:

- **Basic Building Blocks**: Common model patterns like IDs, names, labels, and descriptions
- **Composite Models**: Pre-configured combinations of basic models (e.g., Name + Description)
- **Specialized Models**: Document models, versioning, and external relations
- **View Classes**: Ready-to-use view model implementations extending `Objview`
- **Type Safety**: Full TypeScript interfaces with JOE Framework integration

This library accelerates development by providing standardized, tested model definitions that follow best practices and domain-driven design principles.

## Installation

```bash
npm install joe-models
```

### Peer Dependencies

This library requires:

- `rxjs` ~7.8.1
- `joe-fx` (the core JOE Framework)
- `joe-types` (type definitions)

## Basic Building Blocks

### Identifier Models

Models for entity identification:

```typescript
import { IdData, IdDef, OidData, OidDef, NumIdData, NumIdDef } from 'joe-models';

// String-based ID
interface MyEntity extends IdData {
  // Inherits: id: string
  name: string;
}

// String-based OID (Object ID)
interface MyObject extends OidData {
  // Inherits: oid: string
  value: number;
}

// Numeric ID
interface MyRecord extends NumIdData {
  // Inherits: id: number
  label: string;
}

// Numeric OID
interface MyItem extends NumOidData {
  // Inherits: oid: number
  data: string;
}
```

All identifier models include automatic indexing configuration for efficient lookups.

### Descriptive Models

Models for common descriptive fields:

```typescript
import { NameData, NameDef, LabelData, LabelDef, DescriptionData, DescriptionDef } from 'joe-models';

// Name field (max 120 chars, alphanumeric with spaces)
interface Named extends NameData {
  // Inherits: name: string
}

// Label field (max 250 chars)
interface Labeled extends LabelData {
  // Inherits: label: string
}

// Description field (max 2000 chars, optional)
interface Described extends DescriptionData {
  // Inherits: description: string | undefined
}
```

### Type Model

Model for type classification:

```typescript
import { TypeData, TypeDef } from 'joe-models';

interface TypedEntity extends TypeData {
  // Inherits: type: string
  data: unknown;
}
```

## Composite Models

Pre-built combinations of basic models for common patterns.

### Name + Description

```typescript
import { NameDescData, NameDescDef, NameDescType, NameDescView, NULL_NAMEDESC } from 'joe-models';

// Data interface
const data: NameDescData = {
  name: 'Product',
  description: 'A product in the catalog'
};

// Type definition for JOE Framework
const definition = NameDescDef; // Combines NameDef + DescriptionDef

// Create a view model
const view = new NameDescView(data);
view.name = 'Updated Product';
view.description = 'Updated description';

// Use the null constant
const empty = NULL_NAMEDESC; // { name: '', description: '' }
```

### Object Items (Oitem)

Various combinations of Object ID with labels, names, and descriptions:

```typescript
import { 
  OitemlData, OitemlDef,             // OID + Label
  OitemnData, OitemnDef,             // OID + Name
  OitemdData, OitemdDef,             // OID + Description
  OitemlDescData, OitemlDescDef      // OID + Label + Description
} from 'joe-models';

// Object with ID and label
const item: OitemlData = {
  oid: 'item-123',
  label: 'Item Label'
};

// Object with ID, label, and description
const detailedItem: OitemlDescData = {
  oid: 'item-456',
  label: 'Detailed Item',
  description: 'A comprehensive description'
};

// Use the view class
const itemView = new OitemlDescView(detailedItem);
```

## Specialized Models

### Document Model

Base model for document-like entities with versioning:

```typescript
import { DocumentModelData, DocumentModelDef, DocumentModelView } from 'joe-models';

const document: DocumentModelData = {
  id: 'doc-001',
  _type: 'Invoice',
  _part: 'financial',
  version: {
    createDate: '2026-02-18T10:00:00',
    createBy: 'john.doe',
    updateDate: '2026-02-18T14:30:00',
    updateBy: 'jane.smith'
  }
};

// Create a view
const docView = new DocumentModelView(document);

// Check if it's a new document (no update date)
if (docView.isNew) {
  console.log('This is a new document');
}
```

The `DocumentModel` includes:

- Unique identifier (`id`)
- Type classification (`_type`)
- Partition/category (`_part`)
- Full version tracking
- Automatic indexing by ID and update date

### Version Model

Track creation and modification metadata:

```typescript
import { VersionData, VersionDef, VersionType, VersionView } from 'joe-models';

const version: VersionData = {
  createDate: '2026-02-18T10:00:00',
  createBy: 'system',
  updateDate: '2026-02-18T14:30:00',
  updateBy: 'admin'
};

// Use in your models
interface AuditedEntity {
  id: string;
  version: VersionData;
  data: unknown;
}
```

### External Relations

Models for managing references to external entities:

```typescript
import { ExternalRelationData, ExternalExternalRelation, ExternalRelationType, ExternalRelationView } from 'joe-models';

// Define a reference to an external entity
const relation: ExternalRelationData = {
  refId: 'user-123',
  refType: 'User',
  title: 'John Doe',
  path: '/users/123',
  rev: 'v2.0'
};

// Use the view class with typed value
const relationView = new ExternalRelationView<User>(relation);

// Check state
if (relationView.isAssigned()) {
  console.log('Relation is valid and assigned');
}

// Store a weak reference to the actual value
relationView.value = { id: '123', name: 'John Doe' };
```

> [!TIP]
> `ExternalRelationView` uses `WeakRef` for the value property, preventing memory leaks when holding references to large objects.

### Relation Definition

Simple relation reference model:

```typescript
import { RelationDefData, RelationDefDef } from 'joe-models';

const relationDef: RelationDefData = {
  href: '/api/resources/456',
  rev: 'v1.0',
  title: 'Resource',
  type: 'Document',
  path: '/documents/resource-456'
};
```

## Using Models in Your Application

### Extending Models

Combine and extend basic models to create your domain models:

```typescript
import { IdData, IdDef, NameDescData, NameDescDef, VersionData, VersionDef } from 'joe-models';
import { ObjectDef, Tobject, Objview, IViewElement, PartialData } from 'joe-fx';
import { t } from 'joe-types';

// Define your domain model
interface ProductData extends IdData, NameDescData {
  price: number;
  category: string;
  version: VersionData;
}

// Create the type definition
const ProductDef: ObjectDef<ProductData> = {
  type: 'object',
  title: 'Product',
  extends: [IdDef, NameDescDef],
  properties: {
    price: t.number.double,
    category: t.string.name,
    version: t.object.as(VersionDef)
  },
  required: ['id', 'name', 'description', 'price', 'category'],
  index: { id: 'id', sort: 'name' }
};

// Create a typed object
const ProductType: Tobject<ProductData> = t.object.as(ProductDef);

// Create a view class
class ProductView extends Objview<ProductData> implements ProductData {
  declare id: string;
  declare name: string;
  declare description: string;
  declare price: number;
  declare category: string;
  declare version: VersionData;

  constructor(entity?: PartialData<ProductData>, parent?: IViewElement) {
    super(ProductType, entity, parent);
  }

  get displayPrice(): string {
    return `$${this.price.toFixed(2)}`;
  }
}

ProductType.viewctor = ProductView;
```

### Model Composition

Create complex models by composing multiple basic models:

```typescript
import { OidData, OidDef, NameData, NameDef, TypeData, TypeDef, VersionData, VersionDef } from 'joe-models';

interface ComplexEntity extends OidData, NameData, TypeData {
  version: VersionData;
  metadata: Record<string, unknown>;
}

const ComplexEntityDef: ObjectDef<ComplexEntity> = {
  type: 'object',
  title: 'ComplexEntity',
  extends: [OidDef, NameDef, TypeDef],
  properties: {
    version: t.object.as(VersionDef),
    metadata: t.object._
  },
  required: ['oid', 'name', 'type', 'version'],
  index: { id: 'oid', sort: 'name' }
};
```

## Model Patterns

### Indexing

All models include index configuration for efficient lookups:

```typescript
// IdDef uses 'id' field for indexing
index: { id: 'id' }

// NameDescDef uses 'name' for both ID and sorting
index: { id: 'name', sort: 'name' }

// DocumentModelDef uses compound index for revision tracking
index: { id: 'id', rev: '$>version>updateDate' }
```

### Validation

Models inherit validation from their type definitions:

```typescript
import { NameDescView } from 'joe-models';

const view = new NameDescView();

// Validation (name is required)
const validation = view.validate();
if (validation.withError()) {
  console.log('Validation failed');
}

// Set valid data
view.name = 'Valid Name';
view.description = 'Valid description';

// Now valid
console.log(view.validate().valid); // true
```

## Development

### Build

```bash
ng build joe-models
```

Build artifacts are stored in `dist/joe-models/`.

### Testing

```bash
# Run unit tests with Jest
npm run test

# Or use Angular CLI
ng test joe-models
```

### Publishing

```bash
# Build the library
ng build joe-models

# Navigate to dist folder
cd dist/joe-models

# Publish to npm
npm publish
```

## API Reference

### Basic Models

- **`IdData`** / **`IdDef`**: String-based ID
- **`OidData`** / **`OidDef`**: String-based Object ID
- **`NumIdData`** / **`NumIdDef`**: Numeric ID
- **`NumOidData`** / **`NumOidDef`**: Numeric Object ID
- **`NameData`** / **`NameDef`**: Name field
- **`LabelData`** / **`LabelDef`**: Label field
- **`DescriptionData`** / **`DescriptionDef`**: Description field
- **`TypeData`** / **`TypeDef`**: Type classification

### Exported Composite Models

- **`NameDescData`** / **`NameDescDef`** / **`NameDescView`**: Name + Description
- **`OitemlData`** / **`OitemlDef`**: OID + Label
- **`OitemnData`** / **`OitemnDef`**: OID + Name
- **`OitemdData`** / **`OitemdDef`**: OID + Description
- **`OitemlDescData`** / **`OitemlDescDef`** / **`OitemlDescView`**: OID + Label + Description

### Exported Specialized Models

- **`DocumentModelData`** / **`DocumentModelDef`** / **`DocumentModelView`**: Document with versioning
- **`VersionData`** / **`VersionDef`** / **`VersionView`**: Version tracking
- **`ExternalRelationData`** / **`ExternalExternalRelation`** / **`ExternalRelationView`**: External entity reference
- **`RelationDefData`** / **`RelationDefDef`**: Relation definition

### Constants

- **`NULL_NAMEDESC`**: Empty NameDesc object

## Integration with JOE Framework

This library is designed to work seamlessly with:

- **[joe-fx](../joe-fx)**: Core JOE Framework
- **[joe-types](../joe-types)**: Type definitions library
- **[joe-viewmodels](../joe-viewmodels)**: View model utilities
- **[joe-store-api](../joe-store-api)**: Store and persistence layer

## Best Practices

1. **Extend, Don't Modify**: Extend basic models rather than modifying them
2. **Use Composition**: Compose multiple models to create complex domain models
3. **Leverage Views**: Use provided view classes for reactive state management
4. **Follow Patterns**: Use established patterns (ID, Name, Description, Version)
5. **Index Wisely**: Configure appropriate indexes for your use cases
6. **Type Safety**: Leverage TypeScript interfaces for compile-time safety

---

Part of the [JOE Framework](../../README.md) ecosystem.

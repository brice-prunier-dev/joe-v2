# joe-types

Pre-defined type definitions and utilities for the JOE Framework, providing a comprehensive library of validated, reusable type definitions for common domain model patterns.

## Overview

`joe-types` is a foundational library for the JOE Framework that provides:

- **Pre-built Type Definitions**: Ready-to-use type definitions for strings, numbers, and booleans with built-in validation
- **Common Patterns**: Email, URL, GUID, paths, dates, colors, and more
- **String Utilities**: Helper functions for parsing and manipulating tokenized strings
- **Relation Types**: Interfaces for managing external model references
- **Centralized Access**: The `t` object provides convenient access to all type definitions

This library eliminates the need to repeatedly define common validation rules and type constraints across your application.

## Installation

```bash
npm install joe-types
```

### Peer Dependencies

This library requires:

- `@angular/core` ^18.1.3 or higher
- `rxjs` ~7.8.1
- `joe-fx` (the core JOE Framework)

## Usage

### Basic Type Definitions

Import the `t` object to access all predefined type definitions:

```typescript
import { t } from 'joe-types';

// Define a model with validated fields
const userModel = {
  email: t.string.email,        // Validates email format
  age: t.number.uint,            // Unsigned integer
  isActive: t.bool._,            // Boolean field
  website: t.string.url,         // URL with validation
  id: t.string.guid              // GUID format
};
```

### String Types

The library provides numerous string type definitions with built-in validation:

```typescript
import { t } from 'joe-types';

// Common string types
t.string._                  // General string (max 4000 chars)
t.string.text               // Free text (max 2000 chars)
t.string.smalltext          // Medium text (max 1000 chars)
t.string.lines              // Short text (max 500 chars)
t.string.comment            // Comment field (max 250 chars)

// Identifiers and tokens
t.string.id                 // ID token (max 150 chars)
t.string.guid               // GUID format {8}-{4}-{4}-{4}-{12}
t.string.token              // Alphanumeric with - and _ (max 150 chars)
t.string.slug               // URL-friendly slug

// Names and labels
t.string.name               // Name field (max 120 chars, alphanumeric with spaces)
t.string.word               // Single word (max 35 chars)
t.string.words              // Multiple words (max 150 chars)

// Network and web
t.string.email              // Email validation
t.string.url                // Full URL (http(s)://...)
t.string.uri                // URI format (uri:xxxx-yyy:zzz)
t.string.httpdomain         // HTTP domain without path
t.string.host               // Hostname without protocol
t.string.iprange            // IP address format

// Paths
t.string.path               // Path starting with / (max 250 chars)
t.string.path2              // Path without leading / (max 250 chars)
t.string.querypath          // Path with query parameters
t.string.pathtemplate       // Path template with placeholders

// Dates
t.string.date_iso           // ISO-8601 date (YYYY-MM-DD)
t.string.datetime_iso       // ISO-8601 datetime (YYYY-MM-DDTHH:mm:ss)
t.string.datetime_iso2      // ISO-8601 datetime (YYYY-MM-DD HH:mm:ssZ)
t.string.date_en            // English format (MM/DD/YYYY)
t.string.date_fr            // French format (DD/MM/YYYY)
t.string.datetime_en        // English datetime (MM/DD/YYYY HH:mm:ss)
t.string.datetime_fr        // French datetime (DD/MM/YYYY HH:mm:ss)

// Visual
t.string.color              // Hex color (#xxxxxx)
```

### Number Types

Validated number type definitions:

```typescript
import { t } from 'joe-types';

// Integer types
t.number.int                // Integer (with no default)
t.number.int_0              // Integer (default: 0)
t.number.uint               // Unsigned integer
t.number.uint_0             // Unsigned integer (default: 0)
t.number.int_stric_positive // Strictly positive integer

// Floating point types
t.number.double             // Double precision float
t.number.double_0           // Double (default: 0.0)
t.number.udouble            // Unsigned double
t.number.udouble_0          // Unsigned double (default: 0.0)
```

### Boolean Types

```typescript
import { t } from 'joe-types';

t.bool._                    // Standard boolean
t.bool.yesno                // Boolean with 'true' as default
```

### Custom Enum Types

Create enum types on-the-fly from string arrays:

```typescript
import { t } from 'joe-types';

const statusType = t.string.enums(
  ['pending', 'approved', 'rejected'] as const,
  'OrderStatus'
);

// Use in your model
const orderModel = {
  status: statusType
};
```

### Relation Types

Define references to external models:

```typescript
import { RelationDefData, ExternalRelationData, ExternalTypedRelationData } from 'joe-types';

// Define a relation reference
const relation: RelationDefData = {
  href: '/api/users/123',
  rev: 'v1.0',
  title: 'User Profile',
  type: 'User'
};

// External relation with metadata
const externalRef: ExternalRelationData = {
  refId: '123',
  refType: 'User',
  title: 'John Doe',
  rev: 'v1.0'
};

// Typed relation with embedded value
interface Address {
  street: string;
  city: string;
}

const typedRelation: ExternalTypedRelationData<Address> = {
  refId: 'addr-456',
  refType: 'Address',
  title: 'Shipping Address',
  value: {
    street: '123 Main St',
    city: 'New York'
  }
};
```

> [!TIP]
> Use `ExternalTypedRelationData` when you need to maintain a snapshot of referenced data, such as preserving an address on an order even if the original address changes.

### String Parsing Utilities

Helper functions for working with tokenized strings:

```typescript
import { readPart, replacePart, PartsEnum } from 'joe-types';

const token = 'user-profile-settings';

// Read parts
const first = readPart(token, PartsEnum.first);      // 'user'
const second = readPart(token, PartsEnum.second);    // 'profile'
const last = readPart(token, PartsEnum.last);        // 'settings'

// Replace parts
const updated = replacePart(token, PartsEnum.second, 'account');
// Result: 'user-account-settings'

// Custom separators
const path = 'home/user/documents';
const folder = readPart(path, PartsEnum.second, '/');  // 'user'
```

## Type Definition Structure

All type definitions follow the JOE Framework schema:

```typescript
import { StringDef, NumberDef } from 'joe-fx';

// Example string definition
const EMAIL: StringDef = {
  type: 'string',
  title: 'EMAIL',
  minlength: 5,
  maxlength: 150,
  pattern: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$',
  patternModel: 'user@domain.ext'
};

// Example number definition  
const UINT: NumberDef = {
  type: 'number',
  title: 'UINT',
  pattern: NumberPattern.UINT,
  minimum: 0,
  maximum: Number.MAX_SAFE_INTEGER
};
```

## Constants

Default values for unassigned IDs:

```typescript
import { DEFAULT_STR_ID, DEFAULT_NUM_ID } from 'joe-types';

console.log(DEFAULT_STR_ID);  // '_'
console.log(DEFAULT_NUM_ID);   // 0
```

## API Reference

### Main Export

- **`t`**: Centralized object providing access to all type definitions
  - `t.string.*`: String type definitions
  - `t.number.*`: Number type definitions
  - `t.bool.*`: Boolean type definitions
  - `t.none`: Empty type definition

### String Utilities

- **`readPart(token, part, sep?)`**: Extract a part from a tokenized string
- **`replacePart(token, part, by, sep?)`**: Replace a part in a tokenized string
- **`PartsEnum`**: Enum for specifying parts (first, second, third, fourth, fifth, last)

### Relation Interfaces

- **`RelationDefData`**: Model reference definition
- **`ExternalRelationData`**: External model reference
- **`ExternalTypedRelationData<T>`**: Typed external reference with embedded value

### Utilities

- **`nowIsoLabel()`**: Get current timestamp as ISO string (without milliseconds)

## Development

### Build

```bash
ng build joe-types
```

Build artifacts are stored in `dist/joe-types/`.

### Testing

```bash
# Run unit tests
ng test joe-types

# Run tests with Jest
npm run test:joe-types
```

### Publishing

```bash
# Build the library
ng build joe-types

# Navigate to dist folder
cd dist/joe-types

# Publish to npm
npm publish
```

## Integration with JOE Framework

This library is designed to work seamlessly with [joe-fx](../joe-fx), the core JOE Framework library. Type definitions from `joe-types` can be used directly with JOE's type system:

```typescript
import { Tstring, Tnumber, createModel } from 'joe-fx';
import { t } from 'joe-types';

// Mix predefined and custom types
const userModel = createModel({
  email: t.string.email,
  age: t.number.uint_0,
  customField: new Tstring({ 
    type: 'string', 
    title: 'CustomField',
    maxlength: 100 
  })
});
```

> [!NOTE]
> The `t` object is dynamically extensible. You can add your own types using `t.string.set()` to share custom type definitions across your application.

## Best Practices

1. **Reuse Over Recreation**: Use predefined types instead of creating new ones when possible
2. **Consistent Validation**: Leverage built-in validation patterns for data consistency
3. **Type Extension**: Extend existing types rather than modifying them directly
4. **Enum Types**: Use `t.string.enums()` for creating validated enum fields
5. **Relations**: Use appropriate relation types for model references to maintain referential integrity

---

Part of the [JOE Framework](../../README.md) ecosystem.

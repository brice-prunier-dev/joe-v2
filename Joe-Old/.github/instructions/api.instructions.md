---
description: 'API-specific C# guidance for the ORex API project structure and conventions.'
applyTo: 'api/**/*.cs'
---

# API Project Instructions

## Purpose
- This file guides C# development specifically for the `api/` project in the ORex repository.
- Focus on the API skeleton under `api/src/ORex`, the supporting domain and infrastructure projects, and the `api/tests` coverage.

## Project Structure
- `api/src/ORex` is the ASP.NET Core Web API entrypoint.
- `api/src/ORex.Domain.Models` contains DTOs and domain models.
- `api/src/ORex.Domain.Services` contains service logic and business behavior.
- `api/src/ORex.Infra.*` contains infrastructure adapters for Cosmos DB, external services, Okta, and other persistence/external integration.
- `api/srs/ORex.Domain.Core` contains shared domain core definitions and interfaces used across projects.
- `api/tests/ORex.Tests` contains unit and integration tests for the API and domain logic.

## General C# Conventions
- Prefer file-scoped namespaces and single-line `using` directives.
- Follow PascalCase for public types and methods, camelCase for private fields and local variables.
- Use `nameof()` instead of string literals for member references.
- Use `is null` / `is not null` rather than `== null` / `!= null`.
- Favor pattern matching and switch expressions when handling type or value branches.

### Naming Precedence and Serialization Mapping
1. **CLR Code**: Always use C# naming conventions (PascalCase for public members).
2. **JSON Serialization**: When CLR property names differ from persisted JSON field names, use `[JsonPropertyName(...)]` from `System.Text.Json` to map them.
3. **Document Root Classes**: Append the `Doc` suffix only to top-level document/aggregate root classes persisted to Cosmos DB (e.g., `OrderDoc`, `CustomerDoc`). Do not append `Doc` to nested or value object classes.

**Example**: A CLR property `public string Id { get; set; }` is annotated with `[JsonPropertyName("id")]` to serialize to lowercase `"id"` in JSON while maintaining C# naming conventions in code.

## Web API Patterns
- Use `WebApplication.CreateBuilder` and minimal Program.cs composition as shown in `api/src/ORex/Program.cs`.
- Register services through extension methods like `ConfigureCore()`, `ConfigureInfraCosmosDb()`, `ConfigureInfraOkta()`, and `ConfigureDomainServices()`.
- Keep controller behavior thin: controllers should act as request/response translators, delegating business logic to services.
- Use `MapControllers()` with conventional routing. Apply route token transformation to slugify routes only when the public API contract requires kebab-case paths (document this requirement in API design decisions). If no public contract specifies slugified routes, use default PascalCase route parameters.

## Dependency Injection
- Add services to the DI container in `Program.cs` or dedicated extension classes.
- Keep service registration modular and grouped by concern:
  - `AddOktaAuthentication()` for auth.
  - `AddAuthorization()` for policies.
  - `AddApiSwagger()` for OpenAPI registration.
  - `AddHttpClient()` and `AddMemoryCache()` for common HTTP and caching concerns.
- Prefer constructor injection for controller and service dependencies.

## Authentication and Authorization
- Use Okta-based authentication and JWT Bearer where the API skeleton already supports it.
- Protect endpoints with policies and `[Authorize]` attributes.
- Keep auth registration centralized in helper or extension methods.

## Logging and Observability
- Use Serilog, as configured in `Program.cs`.
- Register `Serilog.ILogger` as a singleton and call `UseSerilog()` on the host builder.
- Add request logging with `UseSerilogRequestLogging()` and `builder.Services.AddHttpLogging()`.

## Caching and Performance
- Use `AddMemoryCache()` with explicit `SizeLimit`, `CompactionPercentage`, and `ExpirationScanFrequency` as shown in `Program.cs`.
- **Always assign `Size` to cache entries when `SizeLimit` is configured**. Validate this in helper methods and throw `ArgumentException` if a cache entry is created without `Size`.
- Example: `if (cacheOptions.Size == null) throw new ArgumentException("Cache entry must have Size when SizeLimit is configured.");`
- Keep caching decisions explicit and documented in code comments.

## API Documentation
- Use Swagger/OpenAPI with `AddEndpointsApiExplorer()` and `AddSwaggerGen()`.
- Keep documentation annotations and endpoint summaries up to date.
- Prefer explicit response types and schema definitions for public API endpoints.

## Testing
- Place API tests in `api/tests/ORex.Tests`.
- Test critical flows, including authentication, authorization, controller routing, and service behavior.
- **Unit Tests**: Mock external dependencies such as Okta and Cosmos DB adapters using interfaces and dependency injection.
- **Integration Tests**: Use a Cosmos DB emulator or a dedicated test Cosmos DB instance and a test Okta configuration token provider. Configure `Program.cs` to accept test overrides (e.g., connection strings from environment variables) and provide sample test fixture setup that demonstrates initialization.
- Ensure tests reflect the same abstractions and registration patterns used by `Program.cs`.

## Naming and Code Organization
- Keep namespaces aligned with project folders.
- Organize API code into feature areas like `Controllers`, `Authorizations`, `Swaggers`, `Splunk`, and `Infra`.
- Keep extension methods and registration helpers in clearly named files such as `ServiceCollectionExtensions.cs`.

## Configuration
- Use `appsettings.json` and environment-specific overrides under `api/src/ORex`.
- Store secrets in user secrets or secure configuration stores rather than checked-in files.
- Prefer strongly typed configuration objects and bind them using `builder.Configuration.GetSection(...)`.

### Configuration Validation and Startup Failures
- Validate all required configuration values at application startup.
- If required secrets or configuration values (e.g., Okta.ClientId, Cosmos.ConnectionString) are missing or invalid, throw an explicit `ConfigurationException` with a clear message and fail fast.
- Example: `if (string.IsNullOrWhiteSpace(config.Okta.ClientId)) throw new ConfigurationException("Missing required configuration: Okta.ClientId");`
- For external service failures during startup (Okta, Cosmos DB), implement health checks and either (a) fail fast with a clear error log and non-zero exit code, or (b) start in degraded mode with disabled endpoints. Document which behavior is preferred for your deployment scenario.

## When to Use This Instruction File
- Apply these rules only to the API project under `api/`.
- For general C# style and broader library guidance, prefer the existing `csharp.instructions.md` file.
- This file is specifically for API project structure, service registration, middleware, and infrastructure integration.

## Layer Architecture

### Models:  `ORex.Domain.Core` and  `ORex.Domain.Models`
- Define  domain models document. a domain model is a representation of a real-world entity or concept that is relevant to the business domain. It encapsulates the data and behavior associated with that entity, providing a structured way to manage and manipulate it within the application.
- Models are most of the time an hiearchy of classes that represent different entities in the domain. They can include properties, methods, and relationships to other models. 
- Append the suffix `Doc` only to top-level document/aggregate root classes persisted to Cosmos DB (e.g., `OrderDoc`, `CustomerDoc`). Do not append `Doc` to nested or value object classes. Document classes have the following standard properties: 
 - `Id` property of type string (CLR) serialized to JSON as `"id"` using `[JsonPropertyName("id")]`, which serves as the unique identifier for the document.
 - `PartitionKey` property of type string (CLR) serialized to JSON as `"partitionKey"`, which is used for partitioning the data in the database.
 - `Type` property of type string (CLR) serialized to JSON as `"type"`, which indicates the type of the document. This can be used to differentiate between different types of documents within the same collection.
 - `Data<T>` property of generic type T (CLR) serialized to JSON as `"data"` using `[JsonPropertyName("data")]`, which holds the strongly-typed domain data of the document. Document expected T schemas and provide versioning guidance for schema evolution.
 - `History` property of type `List<DocHistoryData>` (CLR) serialized to JSON as `"history"`, which contains historical information about the document, such as creation and modification timestamps, and possibly a history of changes. This is useful for auditing and tracking the lifecycle of the document.
- All the classes that define business domain concepts without having to enforce a document structure ends them with `Data`.
####  `ORex.Domain.Core` 
This project enforce the core definitions for a document design of `Domain Models.
####  `ORex.Domain.Models` 
This project implements the diferrent `Domain Data & Documents` that compose ORex use cases.
As each document is expected to be handled by a `?Service` or a `?Orchestrator` the project expose via the Ìnterfaces`sub directory all the abstractions of the services and orchestrators that handle the documents defined in the `Domain.Models` project. This is to allow the `Domain.Services` project to reference the `Domain.Models` project without creating a circular dependency, as the `Domain.Services` project will only reference the interfaces defined in the `Domain.Models` project and not the concrete implementations of the services and orchestrators. This also allows for better separation of concerns and maintainability of the code, as the `Domain.Models
### Services:   `ORex.Domain.Services`
A Service is dedicated to a specific `Domain Document` and encapsulates the business logic and behavior related to that document. 
Services are responsible for implementing the operations and rules that govern the lifecycle of the document, such as creation, modification, validation, and any domain-specific actions. 
To enforce a clear separation of concerns `Service` classes have two flavours:
- `{Domain Model}Service`: A service that expose all the `read` operations required by the application regarding the `Domain Model Document` handle by this `Service`.
- `{Domain Model}CommandsService`: A service that expose all the mutation operations required by the application regarding the `Domain Model Document` handle by this `Service`.

To make it more clear, for a `Domain Model Document` named `OrderDoc`, we would have an `OrderService` that handles all the read operations related to `OrderDoc`, and an `OrderCommandsService` that handles all the mutation operations related to `OrderDoc`. This separation allows for better organization and maintainability of the code, as well as clearer intent when working with the services.
A `{Domain Model}CommandsService` expose a `DocumentService` property that is reference to the `{Domain Model}Service` that handle the same `Domain Model Document`. This is to allow the reuse of the read operations in the mutation operations when needed. For example, if we need to validate some business rules before allowing a mutation operation, we can use the read operations from the `DocumentService` to retrieve the current state of the document and perform the necessary checks before allowing the mutation to proceed.

### Services:   `ORex.Domain.Orchestrators`
An Orchestrator is a higher-level service that coordinates multiple `Domain Services` to implement complex business processes or use cases that involve multiple documents and operations.
Orchestrators are responsible for managing the flow of operations across different services, ensuring that the necessary steps are executed in the correct order, and handling any necessary transactions or compensations.
Orchestrators typically do not contain business logic themselves, but rather delegate to the underlying services to perform the actual work. They act as a conductor, orchestrating the interactions between different services to achieve a specific outcome or complete a business process.

### Infra: `ORex.Infra.*`
The `ORex.Infra.*` projects contain infrastructure adapters for Cosmos DB, external services, Okta, and other persistence/external integration. These projects are responsible for implementing the necessary code to interact with external systems and services, such as databases, authentication providers, and third-party APIs.

#### Infrastructure to Domain Model Mapping Rule
**Infrastructure services MUST return domain models, not infrastructure-specific models.** When an infrastructure service retrieves data from an external system (e.g., Promethee API, Cosmos DB), it is responsible for mapping the external response types to domain models defined in `ORex.Domain.Core` or `ORex.Domain.Models`.

- **Do**: Return `Task<IList<User>>` from `IPrometheeService.GetResourcesByOrganizationIdAsync(int orgId)`.
- **Don't**: Return `Task<IList<PrometheeResource>>` and expect the Domain.Services layer to perform the mapping.

This ensures:
1. **Clean domain layer**: Domain services work only with domain models and do not depend on infrastructure-specific types.
2. **Encapsulation**: External API response structures are encapsulated within the infrastructure layer.
3. **Testability**: Domain services can be tested with simple domain model mocks without understanding external API contracts.
4. **Single responsibility**: Mapping logic lives in one place (infrastructure), either inline in the service or using shared mapping helpers.

The infrastructure references `Domain Models` but not the opposite, to enforce a clear separation of concerns and to allow for better maintainability and testability of the code. By keeping the infrastructure code separate from the domain models, we can ensure that changes to the infrastructure do not affect the core business logic and vice versa. This also allows for easier testing, as we can mock or stub the infrastructure dependencies when testing the domain logic without having to worry about the complexities of the external systems.
# Build context = thư mục gốc repo (xem docker-compose.yml). Chỉ copy Contracts + Delivery,
# KHÔNG copy src/SmartShop.* của Core — chứng minh service deploy độc lập.

# ── Stage 1: Restore (chỉ copy csproj để cache layer) ─────────────────────────
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS restore
WORKDIR /app

COPY src/Shared/SmartShop.Contracts/SmartShop.Contracts.csproj                                            src/Shared/SmartShop.Contracts/
COPY src/Shared/SmartShop.Shared.Messaging/SmartShop.Shared.Messaging.csproj                              src/Shared/SmartShop.Shared.Messaging/
COPY src/Services/Delivery/SmartShop.Delivery.Domain/SmartShop.Delivery.Domain.csproj                      src/Services/Delivery/SmartShop.Delivery.Domain/
COPY src/Services/Delivery/SmartShop.Delivery.Application/SmartShop.Delivery.Application.csproj            src/Services/Delivery/SmartShop.Delivery.Application/
COPY src/Services/Delivery/SmartShop.Delivery.Infrastructure/SmartShop.Delivery.Infrastructure.csproj      src/Services/Delivery/SmartShop.Delivery.Infrastructure/
COPY src/Services/Delivery/SmartShop.Delivery.API/SmartShop.Delivery.API.csproj                            src/Services/Delivery/SmartShop.Delivery.API/

RUN dotnet restore src/Services/Delivery/SmartShop.Delivery.API/SmartShop.Delivery.API.csproj

# ── Stage 2: Publish ──────────────────────────────────────────────────────────
FROM restore AS publish
COPY src/Shared/SmartShop.Contracts/ src/Shared/SmartShop.Contracts/
COPY src/Shared/SmartShop.Shared.Messaging/ src/Shared/SmartShop.Shared.Messaging/
COPY src/Services/Delivery/          src/Services/Delivery/
RUN dotnet publish src/Services/Delivery/SmartShop.Delivery.API/SmartShop.Delivery.API.csproj \
    -c Release --no-restore -o /app/publish

# ── Stage 3: Runtime ──────────────────────────────────────────────────────────
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app

RUN adduser --disabled-password --gecos "" appuser \
    && chown -R appuser /app
USER appuser

COPY --from=publish /app/publish .

# REST thuần HTTP/1.1 — KHÔNG cần Kestrel EndpointDefaults Http2 như Inventory (gRPC).
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080
ENV ASPNETCORE_ENVIRONMENT=Production

ENTRYPOINT ["dotnet", "SmartShop.Delivery.API.dll"]

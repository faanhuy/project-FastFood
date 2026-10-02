FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY ["src/SmartShop.Gateway/SmartShop.Gateway.csproj", "SmartShop.Gateway/"]
RUN dotnet restore "SmartShop.Gateway/SmartShop.Gateway.csproj"
COPY src/SmartShop.Gateway/ SmartShop.Gateway/
WORKDIR "/src/SmartShop.Gateway"
RUN dotnet build "SmartShop.Gateway.csproj" -c Release -o /app/build

FROM build AS publish
RUN dotnet publish "SmartShop.Gateway.csproj" -c Release -o /app/publish
ENV DOTNET_RUNNING_IN_CONTAINER=true
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS base
FROM base AS final
WORKDIR /app
COPY --from=publish /app/publish .
ENTRYPOINT ["dotnet", "SmartShop.Gateway.dll"]
using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SmartShop.Delivery.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddClientEventIdToShipmentEvents : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "client_event_id",
                table: "shipment_events",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_shipment_events_client_event_id",
                table: "shipment_events",
                column: "client_event_id",
                unique: true,
                filter: "client_event_id IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_shipment_events_client_event_id",
                table: "shipment_events");

            migrationBuilder.DropColumn(
                name: "client_event_id",
                table: "shipment_events");
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SmartShop.Delivery.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddCustomerUserIdToShipments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "customer_user_id",
                table: "shipments",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_shipments_customer_user_id",
                table: "shipments",
                column: "customer_user_id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_shipments_customer_user_id",
                table: "shipments");

            migrationBuilder.DropColumn(
                name: "customer_user_id",
                table: "shipments");
        }
    }
}

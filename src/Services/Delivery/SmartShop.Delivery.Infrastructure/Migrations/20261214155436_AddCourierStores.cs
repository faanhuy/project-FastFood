using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SmartShop.Delivery.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddCourierStores : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "courier_stores",
                columns: table => new
                {
                    courier_id = table.Column<Guid>(type: "uuid", nullable: false),
                    store_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_courier_stores", x => new { x.courier_id, x.store_id });
                    table.ForeignKey(
                        name: "fk_courier_stores_couriers_courier_id",
                        column: x => x.courier_id,
                        principalTable: "couriers",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_courier_stores_store_id",
                table: "courier_stores",
                column: "store_id");

            // Chuyển dữ liệu cũ (1 store/courier) sang bảng nối TRƯỚC khi xóa cột.
            migrationBuilder.Sql(
                "INSERT INTO courier_stores (courier_id, store_id) " +
                "SELECT id, store_id FROM couriers " +
                "WHERE store_id <> '00000000-0000-0000-0000-000000000000';");

            migrationBuilder.DropIndex(
                name: "ix_couriers_store_id_is_active",
                table: "couriers");

            migrationBuilder.DropColumn(
                name: "store_id",
                table: "couriers");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "store_id",
                table: "couriers",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            // Khôi phục 1 store/courier (lấy chi nhánh đầu tiên) trước khi xóa bảng nối.
            migrationBuilder.Sql(
                "UPDATE couriers SET store_id = x.store_id FROM (" +
                "  SELECT DISTINCT ON (courier_id) courier_id, store_id " +
                "  FROM courier_stores ORDER BY courier_id, store_id" +
                ") x WHERE x.courier_id = couriers.id;");

            migrationBuilder.DropTable(
                name: "courier_stores");

            migrationBuilder.CreateIndex(
                name: "ix_couriers_store_id_is_active",
                table: "couriers",
                columns: new[] { "store_id", "is_active" });
        }
    }
}

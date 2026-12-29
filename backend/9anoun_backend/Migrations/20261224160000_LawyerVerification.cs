using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace _9anoun_backend.Migrations
{
    /// <inheritdoc />
    public partial class LawyerVerification : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_LawyerProfiles_BarNumber",
                table: "LawyerProfiles");

            migrationBuilder.AddColumn<int>(
                name: "CodeAttempts",
                table: "LawyerProfiles",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "CodeExpiresAt",
                table: "LawyerProfiles",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CodeHash",
                table: "LawyerProfiles",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "CreatedAt",
                table: "LawyerProfiles",
                type: "datetime2",
                nullable: false,
                defaultValueSql: "SYSUTCDATETIME()");

            migrationBuilder.AddColumn<string>(
                name: "Governorate",
                table: "LawyerProfiles",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RejectionReason",
                table: "LawyerProfiles",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Section",
                table: "LawyerProfiles",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "VerificationNote",
                table: "LawyerProfiles",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "VerifiedAt",
                table: "LawyerProfiles",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "VerifiedById",
                table: "LawyerProfiles",
                type: "nvarchar(450)",
                maxLength: 450,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "VerifiedUntil",
                table: "LawyerProfiles",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_LawyerProfiles_BarNumber",
                table: "LawyerProfiles",
                column: "BarNumber",
                unique: true,
                filter: "[IsVerified] = 1");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_LawyerProfiles_BarNumber",
                table: "LawyerProfiles");

            migrationBuilder.DropColumn(
                name: "CodeAttempts",
                table: "LawyerProfiles");

            migrationBuilder.DropColumn(
                name: "CodeExpiresAt",
                table: "LawyerProfiles");

            migrationBuilder.DropColumn(
                name: "CodeHash",
                table: "LawyerProfiles");

            migrationBuilder.DropColumn(
                name: "CreatedAt",
                table: "LawyerProfiles");

            migrationBuilder.DropColumn(
                name: "Governorate",
                table: "LawyerProfiles");

            migrationBuilder.DropColumn(
                name: "RejectionReason",
                table: "LawyerProfiles");

            migrationBuilder.DropColumn(
                name: "Section",
                table: "LawyerProfiles");

            migrationBuilder.DropColumn(
                name: "VerificationNote",
                table: "LawyerProfiles");

            migrationBuilder.DropColumn(
                name: "VerifiedAt",
                table: "LawyerProfiles");

            migrationBuilder.DropColumn(
                name: "VerifiedById",
                table: "LawyerProfiles");

            migrationBuilder.DropColumn(
                name: "VerifiedUntil",
                table: "LawyerProfiles");

            migrationBuilder.CreateIndex(
                name: "IX_LawyerProfiles_BarNumber",
                table: "LawyerProfiles",
                column: "BarNumber",
                unique: true);
        }
    }
}

using FluentAssertions;
using Moq;
using SmartShop.Application.Features.AppSettings.Commands.UpsertAppSetting;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;
using Xunit;

namespace SmartShop.Application.Tests.AppSettings;

public class UpsertAppSettingCommandTests
{
    private readonly Mock<IAppSettingRepository> _repo = new();

    [Fact]
    public async Task Handle_UpsertsAndReturnsSavedSetting()
    {
        var command = new UpsertAppSettingCommand("AI:Search:TopN", "10", "number", "Số kết quả");
        _repo.Setup(r => r.GetAsync("AI:Search:TopN", It.IsAny<CancellationToken>()))
            .ReturnsAsync(AppSetting.Create("AI:Search:TopN", "10", "number", "Số kết quả"));

        var dto = await new UpsertAppSettingCommandHandler(_repo.Object).Handle(command, default);

        dto.Key.Should().Be("AI:Search:TopN");
        dto.Value.Should().Be("10");
        _repo.Verify(r => r.UpsertAsync(It.IsAny<AppSetting>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Theory]
    [InlineData("AI:Search:TopN", "abc", "number")]   // number nhưng giá trị không phải số
    [InlineData("AI:Search:TopN", "khong", "boolean")] // boolean nhưng không phải true/false
    [InlineData("key co dau cach", "1", "text")]      // key sai định dạng
    [InlineData("AI:Search:TopN", "1", "json")]       // kiểu không hỗ trợ
    public void Validator_RejectsInvalidInput(string key, string value, string dataType)
    {
        var result = new UpsertAppSettingCommandValidator().Validate(
            new UpsertAppSettingCommand(key, value, dataType, null));

        result.IsValid.Should().BeFalse();
    }

    [Theory]
    [InlineData("AI:Search:TopN", "8", "number")]
    [InlineData("Site:Name", "SmartShop", "text")]
    [InlineData("Feature:Enabled", "true", "boolean")]
    public void Validator_AcceptsValidInput(string key, string value, string dataType)
    {
        var result = new UpsertAppSettingCommandValidator().Validate(
            new UpsertAppSettingCommand(key, value, dataType, "mô tả"));

        result.IsValid.Should().BeTrue();
    }
}

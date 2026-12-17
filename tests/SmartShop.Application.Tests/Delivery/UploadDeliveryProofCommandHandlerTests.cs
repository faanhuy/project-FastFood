using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Moq;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Features.Delivery.Commands.UploadDeliveryProof;
using Xunit;

namespace SmartShop.Application.Tests.Delivery;

public class UploadDeliveryProofCommandHandlerTests
{
    private readonly Mock<IFileStorageService> _fileStorageMock = new();

    private UploadDeliveryProofCommandHandler CreateHandler() => new(_fileStorageMock.Object);

    private static IFormFile CreateMockFormFile(
        string fileName = "proof.jpg",
        byte[]? content = null,
        long? length = null)
    {
        content ??= new byte[] { 0xFF, 0xD8, 0xFF, 0x01 };
        var mockFile = new Mock<IFormFile>();
        mockFile.Setup(f => f.FileName).Returns(fileName);
        mockFile.Setup(f => f.Length).Returns(length ?? content.Length);
        mockFile.Setup(f => f.OpenReadStream()).Returns(() => new MemoryStream(content));
        return mockFile.Object;
    }

    [Fact]
    public async Task Handle_ValidFile_UploadsAsDeliveryProofAndReturnsUrl()
    {
        var file = CreateMockFormFile();
        var expectedUrl = "/uploads/delivery-proofs/abc123.jpg";

        _fileStorageMock
            .Setup(s => s.UploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), UploadCategory.DeliveryProof, default))
            .ReturnsAsync(expectedUrl);

        var result = await CreateHandler().Handle(new UploadDeliveryProofCommand(file), default);

        result.Url.Should().Be(expectedUrl);
        _fileStorageMock.Verify(
            s => s.UploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), UploadCategory.DeliveryProof, default),
            Times.Once);
    }

    [Fact]
    public async Task Handle_FileNameWithSpaces_PassesSanitizedName()
    {
        var file = CreateMockFormFile("my proof photo.jpg");

        _fileStorageMock
            .Setup(s => s.UploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), UploadCategory.DeliveryProof, default))
            .ReturnsAsync("/uploads/delivery-proofs/test.jpg");

        await CreateHandler().Handle(new UploadDeliveryProofCommand(file), default);

        _fileStorageMock.Verify(
            s => s.UploadAsync(
                It.IsAny<Stream>(),
                It.Is<string>(name => !name.Contains(' ')),
                UploadCategory.DeliveryProof,
                default),
            Times.Once);
    }

    [Fact]
    public void Validator_EmptyFile_IsInvalid()
    {
        var file = CreateMockFormFile(content: Array.Empty<byte>(), length: 0);

        var result = new UploadDeliveryProofCommandValidator()
            .Validate(new UploadDeliveryProofCommand(file));

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validator_NonImageContent_IsInvalid()
    {
        var file = CreateMockFormFile(content: new byte[] { 0x25, 0x50, 0x44, 0x46 }); // "%PDF"

        var result = new UploadDeliveryProofCommandValidator()
            .Validate(new UploadDeliveryProofCommand(file));

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validator_ValidJpeg_Passes()
    {
        var file = CreateMockFormFile();

        var result = new UploadDeliveryProofCommandValidator()
            .Validate(new UploadDeliveryProofCommand(file));

        result.IsValid.Should().BeTrue();
    }
}

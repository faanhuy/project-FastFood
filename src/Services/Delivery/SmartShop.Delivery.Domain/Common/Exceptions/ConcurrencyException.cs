namespace SmartShop.Delivery.Domain.Common.Exceptions;

public class ConcurrencyException(string message) : Exception(message);

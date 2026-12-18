using AutoMapper;
using Microsoft.Extensions.Logging.Abstractions;
using TaskManager.Application.Categories;

namespace TaskManager.Tests.TestSupport;

internal static class TestMapper
{
    // Loads the real profiles so a broken mapping fails every test that uses it.
    public static IMapper Create()
    {
        var configuration = new MapperConfiguration(
            cfg => cfg.AddMaps(typeof(CategoryMappingProfile).Assembly),
            NullLoggerFactory.Instance);
        configuration.AssertConfigurationIsValid();

        return configuration.CreateMapper();
    }
}

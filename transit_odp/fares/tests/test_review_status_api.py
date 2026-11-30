import pytest
from django_hosts import reverse
from waffle.testutils import override_flag

from config.hosts import PUBLISH_HOST
from transit_odp.fares_validator.factories import FaresValidationResultFactory
from transit_odp.organisation.constants import FaresType
from transit_odp.organisation.factories import DatasetFactory
from transit_odp.users.constants import OrgAdminType
from transit_odp.users.factories import UserFactory

pytestmark = pytest.mark.django_db

FLAG = "is_fares_validator_active"


def get_live_detail(client_factory):
    user = UserFactory(account_type=OrgAdminType)
    org = user.organisations.first()
    dataset = DatasetFactory(dataset_type=FaresType, organisation=org)
    client = client_factory(host=PUBLISH_HOST)
    client.force_login(user)
    url = reverse(
        "nextjs-fares-review-status",
        host=PUBLISH_HOST,
        kwargs={"pk1": org.id, "pk": dataset.id},
    )
    return dataset, lambda: client.get(url, {"revision": "live"}).json()


@pytest.mark.parametrize("flag_active", [True, False])
def test_live_detail_exposes_the_validator_flag(client_factory, flag_active):
    _, get = get_live_detail(client_factory)

    with override_flag(FLAG, active=flag_active):
        assert get()["isFaresValidatorActive"] is flag_active


def test_live_detail_without_a_validation_result_is_non_compliant_without_report(
    client_factory,
):
    _, get = get_live_detail(client_factory)

    with override_flag(FLAG, active=True):
        data = get()

    assert data["isCompliantError"] is True
    assert data["showReportLink"] is False


def test_live_detail_with_violations_is_non_compliant_with_report_link(
    client_factory,
):
    dataset, get = get_live_detail(client_factory)
    FaresValidationResultFactory(
        revision=dataset.live_revision,
        organisation=dataset.organisation,
        count=2,
    )

    with override_flag(FLAG, active=True):
        data = get()

    assert data["isCompliantError"] is True
    assert data["showReportLink"] is True


def test_live_detail_with_no_violations_is_compliant_with_report_link(
    client_factory,
):
    dataset, get = get_live_detail(client_factory)
    FaresValidationResultFactory(
        revision=dataset.live_revision,
        organisation=dataset.organisation,
        count=0,
    )

    with override_flag(FLAG, active=True):
        data = get()

    assert data["isCompliantError"] is False
    assert data["showReportLink"] is True


def test_live_detail_skips_validation_lookup_when_flag_is_off(
    client_factory,
):
    dataset, get = get_live_detail(client_factory)
    FaresValidationResultFactory(
        revision=dataset.live_revision,
        organisation=dataset.organisation,
        count=0,
    )

    with override_flag(FLAG, active=False):
        data = get()

    assert data["isFaresValidatorActive"] is False
    assert data["isCompliantError"] is True
    assert data["showReportLink"] is False

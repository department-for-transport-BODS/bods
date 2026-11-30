import datetime
from unittest.mock import patch

import pytest
import pytz
from django_hosts import reverse

from config.hosts import PUBLISH_HOST
from transit_odp.avl.factories import CAVLValidationTaskResultFactory
from transit_odp.avl.models import CAVLValidationTaskResult
from transit_odp.organisation.factories import (
    AVLDatasetRevisionFactory,
    OrganisationFactory,
)
from transit_odp.users.constants import AccountType, OrgAdminType
from transit_odp.users.factories import AgentUserFactory, UserFactory

pytestmark = pytest.mark.django_db


def get_feed_detail(client_factory, avl_feed_last_checked):
    user = UserFactory(account_type=OrgAdminType)
    revision = AVLDatasetRevisionFactory(
        dataset__organisation=user.organisations.first(),
    )
    dataset = revision.dataset
    dataset.avl_feed_last_checked = avl_feed_last_checked
    dataset.save()
    client = client_factory(host=PUBLISH_HOST)
    client.force_login(user)
    url = reverse(
        "nextjs-avl-detail",
        host=PUBLISH_HOST,
        kwargs={"pk1": dataset.organisation_id, "pk": dataset.id},
    )
    response = client.get(url)
    assert response.status_code == 200
    return response.json()


def test_feed_detail_last_server_update_blank_when_never_checked(client_factory):
    detail = get_feed_detail(client_factory, avl_feed_last_checked=None)
    assert detail["lastServerUpdate"] == ""


def test_feed_detail_last_server_update_uses_last_checked(client_factory):
    detail = get_feed_detail(
        client_factory,
        avl_feed_last_checked=datetime.datetime(2026, 7, 15, 9, 35, tzinfo=pytz.utc),
    )
    assert detail["lastServerUpdate"] == "15 Jul 2026 10:35"


def _org_admin_client(client_factory):
    user = UserFactory(account_type=OrgAdminType)
    client = client_factory(host=PUBLISH_HOST)
    client.force_login(user)
    return user, client


def _api_url(name, dataset):
    return reverse(
        name,
        host=PUBLISH_HOST,
        kwargs={"pk1": dataset.organisation_id, "pk": dataset.id},
    )


def _draft_revision(**kwargs):
    revision = AVLDatasetRevisionFactory(is_published=False, status="success", **kwargs)
    CAVLValidationTaskResultFactory(
        revision=revision,
        status=CAVLValidationTaskResult.SUCCESS,
        result=CAVLValidationTaskResult.VALID,
    )
    return revision


def test_feed_detail_reports_live_revision(client_factory):
    user, client = _org_admin_client(client_factory)
    org = user.organisations.first()
    live = AVLDatasetRevisionFactory(dataset__organisation=org).dataset
    draft_only = _draft_revision(dataset__organisation=org).dataset

    assert client.get(_api_url("nextjs-avl-detail", live)).json()["hasLiveRevision"]
    response = client.get(_api_url("nextjs-avl-detail", draft_only))
    assert response.json()["hasLiveRevision"] is False


@pytest.mark.parametrize("has_live_revision", [False, True])
@patch("transit_odp.organisation.models.data.CAVLService")
def test_publish_redirects_to_public_success_page(
    _cavl, client_factory, has_live_revision
):
    user, client = _org_admin_client(client_factory)
    org = user.organisations.first()
    if has_live_revision:
        dataset = AVLDatasetRevisionFactory(dataset__organisation=org).dataset
        _draft_revision(dataset=dataset)
    else:
        dataset = _draft_revision(dataset__organisation=org).dataset

    response = client.post(_api_url("nextjs-avl-publish", dataset))

    assert response.status_code == 200
    success = "update/success/" if has_live_revision else "success/"
    assert response.json()["redirect"] == (
        f"/org/{org.id}/dataset/avl/{dataset.id}/{success}"
    )


@patch("transit_odp.avl.views.api.delete_dataset_revision")
def test_delete_redirects_to_public_success_page(_delete, client_factory):
    user, client = _org_admin_client(client_factory)
    dataset = _draft_revision(dataset__organisation=user.organisations.first()).dataset

    response = client.post(_api_url("nextjs-avl-delete", dataset))

    assert response.json()["redirect"] == (
        f"/org/{dataset.organisation_id}/dataset/avl/{dataset.id}/delete/success/"
    )


def test_edit_description_redirects_to_public_feed_detail(client_factory):
    user, client = _org_admin_client(client_factory)
    dataset = AVLDatasetRevisionFactory(
        dataset__organisation=user.organisations.first()
    ).dataset

    response = client.post(
        _api_url("nextjs-avl-dataset-edit-save", dataset),
        {"description": "New description", "short_description": "Short"},
    )

    assert response.status_code == 200
    assert response.json()["redirect"] == (
        f"/org/{dataset.organisation_id}/dataset/avl/{dataset.id}/"
    )


def test_requires_attention_ancestor_is_my_for_org_users(client_factory):
    user, client = _org_admin_client(client_factory)
    org = user.organisations.first()

    response = client.get(f"/api/avl/requires-attention/{org.id}/")

    assert response.status_code == 200
    assert response.json()["ancestor"] == "Review My Bus Location Data"


@pytest.mark.parametrize("query", ["", "?summaryOnly=1"])
def test_requires_attention_ancestor_names_the_organisation_for_agents(
    client_factory, query
):
    org = OrganisationFactory(name="Agent Client Org")
    agent = AgentUserFactory(organisations=(org,))
    client = client_factory(host=PUBLISH_HOST)
    client.force_login(agent)

    response = client.get(f"/api/avl/requires-attention/{org.id}/{query}")

    assert response.status_code == 200
    assert response.json()["ancestor"] == "Review Agent Client Org Bus Location Data"


def test_requires_attention_abods_user_in_org_gets_403_like_the_html_view(
    client_factory,
):
    org = OrganisationFactory()
    abods_user = UserFactory(
        account_type=AccountType.abods_user.value, organisations=(org,)
    )
    client = client_factory(host=PUBLISH_HOST)
    client.force_login(abods_user)

    response = client.get(f"/api/avl/requires-attention/{org.id}/")

    assert response.status_code == 403


def test_requires_attention_other_organisation_gets_403_like_the_html_view(
    client_factory,
):
    _, client = _org_admin_client(client_factory)
    other_org = OrganisationFactory()

    response = client.get(f"/api/avl/requires-attention/{other_org.id}/")

    assert response.status_code == 403
